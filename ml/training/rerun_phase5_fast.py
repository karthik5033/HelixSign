"""Fast re-run of Phase 5 RS decoding, Phase 5C, 5D, and 5E (preserving Phase 5B CNN/Kmer warden AUCs)."""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
sys.path.insert(0, str(Path(__file__).parent))

import run_phase5_experiments as p5
from genestamp_ml.bio import (
    assert_protein_identity,
    compute_cai,
    count_forbidden_motifs,
    load_codon_usage,
    max_homopolymer_run,
    mrna_5prime_metrics,
    translate_seq,
)
from genestamp_ml.channel import simulate_channel
from genestamp_ml.dpe import DpeError, embed_dpe, extract_dpe, select_spaced_carriers
from genestamp_ml.embed import embed_bits, find_eligible_positions, get_synonymous_map
from genestamp_ml.extract import extract_bits
from genestamp_ml.nmc import NeuralFamilyModel
from genestamp_ml.sync_hedges import (
    bits_to_bytes,
    decode_hedges_cds,
    encode_dp_hedges_cds,
    encode_hedges_cds,
    rs_decode_16_8,
)
from train_detector import load_split_sequences


def main() -> None:
    t0 = time.time()
    out_path = p5.ARTIFACTS_DIR / "phase5_experiments.json"
    results = json.loads(out_path.read_text(encoding="utf-8"))

    usage = load_codon_usage()
    dicodon_raw = json.loads((p5.ARTIFACTS_DIR / "dicodon_ecoli.json").read_text(encoding="utf-8"))
    dicodon = dicodon_raw.get("transitions", dicodon_raw)
    nmc = NeuralFamilyModel.from_checkpoint(p5.ARTIFACTS_DIR / "nmc" / "nmc.pt", codon_usage=usage)
    ranking = get_synonymous_map(usage)
    codon_table = usage["codon_table"]
    target_genes = p5._load_target_genes()
    _, _ = load_split_sequences("train", max_seqs=10), None
    test_seqs, _ = load_split_sequences("test")
    fit_pool = [s for s in test_seqs if len(find_eligible_positions(s, usage)) >= 140][:100]

    # Re-run Phase 5A RS decoding (keep existing warden AUCs!)
    configs_5a = [
        ("iter_26_sparse_hedges_M160", False, 160, 2, 0, 0.005),
        ("iter_27_dp_hedges_full", True, None, 1, 0, 0.005),
        ("iter_28_dp_hedges_M192_gap2", True, 192, 2, 0, 0.005),
        ("iter_29_dp_hedges_M160_gap2_01pct", True, 160, 2, 0, 0.001),
        ("iter_30_dp_hedges_M160_ramp15", True, 160, 2, 15, 0.005),
    ]
    for name, dp_m, max_c, gap, min_p, ir in configs_5a:
        indel_m = p5._eval_hedges_indel(target_genes, usage, dp_m, max_c, gap, min_p, ir, trials=30)
        results[name].update(indel_m)
        print(name, results[name], flush=True)

    # Re-run Phase 5C Codon-Optimization Attack with fixed RS decode
    fracs = [0.25, 0.50, 0.75, 1.00]
    for iter_name, scheme in [
        ("iter_36_opt_attack_helixsign", "helixsign"),
        ("iter_37_opt_attack_dpe_context", "dpe_context"),
        ("iter_38_opt_attack_dpe_neural", "dpe_neural"),
        ("iter_39_opt_attack_hedges", "hedges"),
        ("iter_40_opt_attack_dp_hedges", "dp_hedges"),
    ]:
        frac_res = {}
        for fr in fracs:
            ok_cnt = 0
            tot_cnt = 0
            bit_sum = 0.0
            for gid, seq in target_genes.items():
                key = f"opt-{gid}".encode("utf-8")
                elig = find_eligible_positions(seq, usage)
                if scheme == "helixsign":
                    tiled = [p5.CW_BITS[i % 128] for i in range(len(elig))]
                    stamped, _ = embed_bits(seq, tiled, elig, usage)
                elif scheme in ("dpe_context", "dpe_neural"):
                    use_pos = elig[:256]
                    stamped, _, _ = embed_dpe(
                        seq, p5.CW_BITS * 4, use_pos, usage, key=key,
                        mode=("neural" if scheme == "dpe_neural" else "context"),
                        dicodon=dicodon, nmc_model=(nmc if scheme == "dpe_neural" else None),
                    )
                else:
                    fn = encode_dp_hedges_cds if scheme == "dp_hedges" else encode_hedges_cds
                    stamped, carriers = fn(seq, p5.CW_BITS, usage, key)
                for tr in range(10):
                    att = p5._codon_optimize_attack(stamped, ranking, codon_table, fr, seed=700 + tr)
                    if scheme == "helixsign":
                        bits_out, _ = extract_bits(att, elig, usage)
                        votes = [0.0] * 128
                        for idx, b in enumerate(bits_out):
                            votes[idx % 128] += 1.0 if b == 1 else -1.0
                        dec_bits = [1 if v > 0 else 0 for v in votes]
                    elif scheme in ("dpe_context", "dpe_neural"):
                        try:
                            ext = extract_dpe(
                                att, elig[:256], usage,
                                mode=("neural" if scheme == "dpe_neural" else "context"),
                                dicodon=dicodon, nmc_model=(nmc if scheme == "dpe_neural" else None),
                            )
                            dec_bits = ext[:128]
                        except DpeError:
                            dec_bits = [0] * 128
                    else:
                        dec_bits, _ = decode_hedges_cds(
                            att, list(translate_seq(seq)), carriers, 128, usage, key,
                            beam_width=64, dp_mode=(scheme == "dp_hedges"),
                        )
                    bit_sum += sum(1 for a, b in zip(dec_bits, p5.CW_BITS) if a == b) / 128.0
                    if rs_decode_16_8(bits_to_bytes(dec_bits)) == p5.PAYLOAD:
                        ok_cnt += 1
                    tot_cnt += 1
            frac_res[f"{int(fr*100)}pct"] = {
                "bit_recovery": round(bit_sum / max(1, tot_cnt), 4),
                "rs_recovery": round(ok_cnt / max(1, tot_cnt), 4),
            }
        results[iter_name] = frac_res
        print(iter_name, frac_res, flush=True)

    # Re-run Phase 5D DPE Block-Size Sweep with fixed RS decode
    configs_5d = [
        ("iter_41_dpe_s2_mo4_sub1pct", 2, 4, 1, 0.01),
        ("iter_42_dpe_s2_mo4_sub2pct", 2, 4, 1, 0.02),
        ("iter_43_dpe_s3_mo8_sub1pct", 3, 8, 1, 0.01),
        ("iter_44_dpe_s3_mo8_sub2pct", 3, 8, 1, 0.02),
        ("iter_45_dpe_s2_mo4_sl2_sub05pct", 2, 4, 2, 0.005),
    ]
    for name, mb, mo, slk, sr in configs_5d:
        bit_accs = []
        rs_ok = 0
        tot = 0
        for gid, seq in target_genes.items():
            key = f"rd-{gid}".encode("utf-8")
            elig = find_eligible_positions(seq, usage)
            try:
                stamped, used_b, _ = embed_dpe(
                    seq, p5.CW_BITS * 4, elig, usage, key=key, mode="context",
                    slack_bits=slk, min_outcomes=mo, max_block=mb, dicodon=dicodon,
                )
            except DpeError:
                continue
            for tr in range(20):
                noisy = simulate_channel(stamped, substitution_rate=sr, indel_rate=0.0, seed=5000 + tr * 31)["noisySequence"]
                try:
                    ext = extract_dpe(
                        noisy, elig, usage, mode="context",
                        slack_bits=slk, min_outcomes=mo, max_block=mb, dicodon=dicodon,
                    )
                except DpeError:
                    ext = [0] * used_b
                if len(ext) >= 128:
                    votes = [0.0] * 128
                    for idx, b in enumerate(ext):
                        votes[idx % 128] += 1.0 if b == 1 else -1.0
                    dec_bits = [1 if v > 0 else 0 for v in votes]
                    bit_accs.append(sum(1 for a, b in zip(dec_bits, p5.CW_BITS) if a == b) / 128.0)
                    if rs_decode_16_8(bits_to_bytes(dec_bits)) == p5.PAYLOAD:
                        rs_ok += 1
                else:
                    bit_accs.append(0.5)
                tot += 1
        results[name] = {
            "bit_recovery": round(sum(bit_accs) / max(1, len(bit_accs)), 4),
            "rs_recovery": round(rs_ok / max(1, tot), 4),
            "total": tot,
        }
        print(name, results[name], flush=True)

    # Re-run Phase 5E with local-window C4 guard & fixed iter_50
    def _stamp_dpe(seq, key, mode):
        elig = [p for p in find_eligible_positions(seq, usage) if p >= 15]
        carriers = select_spaced_carriers(elig, key, 64, min_gap=2)
        w, _, _ = embed_dpe(
            seq, p5.CW_BITS * 4, carriers, usage, key=key, mode=mode,
            slack_bits=1, dicodon=dicodon, nmc_model=(nmc if mode == "neural" else None),
            min_codon_pos=15, max_homopolymer_retry=4, avoid_forbidden_motifs=True,
        )
        return w

    for name, mode in [
        ("iter_47_fitness_dpe_context_c4", "dpe_context_c4"),
        ("iter_48_fitness_dpe_neural_c4", "dpe_neural_c4"),
    ]:
        dgc5, dhp5, dmot, dcai, nhp4 = [], [], [], [], []
        for i, seq in enumerate(fit_pool):
            key = f"fit-{i}".encode("utf-8")
            stamped = _stamp_dpe(seq, key, "context" if mode == "dpe_context_c4" else "neural")
            m0 = mrna_5prime_metrics(seq)
            m1 = mrna_5prime_metrics(stamped)
            dgc5.append(abs(m1["gc5Prime"] - m0["gc5Prime"]))
            dhp5.append(max(0, m1["hairpinScore5Prime"] - m0["hairpinScore5Prime"]))
            dmot.append(max(0, count_forbidden_motifs(stamped)["total"] - count_forbidden_motifs(seq)["total"]))
            dcai.append(compute_cai(stamped, usage) - compute_cai(seq, usage))
            hp0 = max_homopolymer_run(seq)
            hp1 = max_homopolymer_run(stamped)
            nhp4.append(1.0 if (hp1 > 4 and hp1 > hp0) else 0.0)
        n = len(fit_pool)
        results[name] = {
            "mean_abs_delta_gc5": round(sum(dgc5) / n, 4),
            "new_hairpin5_rate": round(sum(1 for x in dhp5 if x > 0) / n, 4),
            "new_forbidden_motif_rate": round(sum(1 for x in dmot if x > 0) / n, 4),
            "mean_delta_cai": round(sum(dcai) / n, 5),
            "new_homopolymer_gt4_rate": round(sum(nhp4) / n, 4),
        }
        print(name, results[name], flush=True)

    yeast_usage = json.loads(json.dumps(usage))
    for c, info in yeast_usage["codon_table"].items():
        at_bonus = sum(1 for b in c if b in ("A", "T"))
        info["frequency"] = round(info["frequency"] * (1.0 + 0.35 * at_bonus), 6)
        info["rscu"] = round(info["rscu"] * (1.0 + 0.35 * at_bonus), 4)
    mh_ok = 0
    for gid, seq in target_genes.items():
        elig = find_eligible_positions(seq, yeast_usage)[:128]
        stamped, used_b, _ = embed_dpe(seq, p5.CW_BITS * 2, elig, yeast_usage, key=b"yeast", mode="global")
        assert_protein_identity(seq, stamped)
        ext = extract_dpe(stamped, elig, yeast_usage, mode="global")
        if ext == (p5.CW_BITS * 2)[:used_b]:
            mh_ok += 1
    results["iter_50_multihost_roundtrip"] = {
        "genes_tested": len(target_genes),
        "exact_roundtrip_and_protein_invariant": mh_ok,
    }
    print("iter_50_multihost_roundtrip", results["iter_50_multihost_roundtrip"], flush=True)

    out_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    log_path = p5.ARTIFACTS_DIR / "experiment_log.json"
    log_data = json.loads(log_path.read_text(encoding="utf-8")) if log_path.exists() else {}
    log_data["phase5"] = results
    log_path.write_text(json.dumps(log_data, indent=2), encoding="utf-8")
    print(f"Done in {time.time() - t0:.1f}s", flush=True)


if __name__ == "__main__":
    main()
