"""
run_phase5_experiments.py — Iterations 26–50:
  - Phase 5A (26–30): DP-HEDGES & Sparse Content-Anchored HEDGES (Stealth vs Indel Pareto)
  - Phase 5B (31–35): Combined C3+C4 DPE Stealth Grinding (KmerXGBoost + CNNDetector)
  - Phase 5C (36–40): Codon-Optimization Attack Benchmark (25%–100% CAI-max)
  - Phase 5D (41–45): DPE Block-Size Rate-Distortion Sweep (max_block in {2,3})
  - Phase 5E (46–50): Wet-Lab Fitness Frontier & Multi-Host Validation
"""
from __future__ import annotations

import json
import random
import sys
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

sys.path.insert(0, str(Path(__file__).parent.parent))
sys.path.insert(0, str(Path(__file__).parent))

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
from genestamp_ml.detectors.cnn_detector import CNNDetector
from genestamp_ml.detectors.kmer_detector import KmerXGBoostDetector
from genestamp_ml.dpe import (
    DpeError,
    embed_dpe,
    extract_dpe,
    select_spaced_carriers,
)
from genestamp_ml.embed import embed_bits, find_eligible_positions, get_synonymous_map
from genestamp_ml.extract import extract_bits
from genestamp_ml.nmc import NeuralFamilyModel
from genestamp_ml.sync_hedges import (
    bits_to_bytes,
    bytes_to_bits,
    decode_hedges_cds,
    encode_dp_hedges_cds,
    encode_hedges_cds,
    rs_decode_16_8,
    rs_decode_with_confidence_erasures,
    rs_encode_16_8,
)
from train_detector import load_split_sequences

ARTIFACTS_DIR = Path(__file__).parent.parent / "artifacts"
TARGET_IDS = ("b3920", "b1703", "b2022", "b0930", "b0568")
PAYLOAD = bytes([0x9B, 0x40, 0xC3, 0x9F, 0x1D, 0xB2, 0xC9, 0xFD])
CW_BYTES = rs_encode_16_8(PAYLOAD)
CW_BITS = bytes_to_bits(CW_BYTES)


def _load_target_genes() -> Dict[str, str]:
    fasta = Path(__file__).parent.parent / "data" / "test_genes.fasta"
    genes: Dict[str, str] = {}
    cur_id: Optional[str] = None
    cur_seq: List[str] = []
    for line in fasta.read_text(encoding="utf-8").splitlines():
        if line.startswith(">"):
            if cur_id and cur_id in TARGET_IDS:
                genes[cur_id] = "".join(cur_seq)
            cur_id = line[1:].split()[0]
            cur_seq = []
        else:
            cur_seq.append(line.strip())
    if cur_id and cur_id in TARGET_IDS:
        genes[cur_id] = "".join(cur_seq)
    return genes


def _eval_hedges_indel(
    genes: Dict[str, str],
    usage: dict,
    dp_mode: bool,
    max_carriers: Optional[int],
    min_gap: int,
    min_codon_pos: int,
    indel_rate: float,
    trials: int = 30,
) -> Dict[str, float]:
    bit_accs: List[float] = []
    rs_ok = 0
    total = 0
    for gid, seq in genes.items():
        key = f"hedges-{gid}".encode("utf-8")
        try:
            if dp_mode:
                stamped, carriers = encode_dp_hedges_cds(
                    seq, CW_BITS, usage, key,
                    max_carriers=max_carriers, min_gap=min_gap, min_codon_pos=min_codon_pos,
                )
            else:
                stamped, carriers = encode_hedges_cds(
                    seq, CW_BITS, usage, key,
                    max_carriers=max_carriers, min_gap=min_gap, min_codon_pos=min_codon_pos,
                )
        except ValueError:
            continue
        ref_aas = list(translate_seq(seq))
        for t in range(trials):
            res = simulate_channel(stamped, substitution_rate=0.0, indel_rate=indel_rate, seed=9000 + t * 131 + len(gid))
            noisy = res["noisySequence"]
            dec_bits, confs = decode_hedges_cds(
                noisy, ref_aas, carriers, len(CW_BITS), usage, key,
                beam_width=128, indel_penalty=1.35, sub_cost=1.05, dp_mode=dp_mode,
            )
            bit_acc = sum(1 for a, b in zip(dec_bits, CW_BITS) if a == b) / len(CW_BITS)
            bit_accs.append(bit_acc)
            # Erasure-aware RS(16,8): mark lowest-confidence bytes (up to 6) if hard decode fails
            msg = rs_decode_with_confidence_erasures(dec_bits, confs, max_erasure_bytes=6)
            if msg == PAYLOAD:
                rs_ok += 1
            total += 1
    return {
        "bit_recovery": round(sum(bit_accs) / max(1, len(bit_accs)), 4),
        "rs_recovery": round(rs_ok / max(1, total), 4),
        "rs_ok": rs_ok,
        "total": total,
    }


def _eval_informed_warden(
    train_nat: List[str],
    test_nat: List[str],
    stamp_fn,
    eval_cnn: bool = True,
) -> Dict[str, float]:
    train_wm: List[str] = []
    for i, s in enumerate(train_nat):
        w = stamp_fn(s, f"train-{i}".encode("utf-8"))
        if w is not None:
            train_wm.append(w)
    test_wm: List[str] = []
    for i, s in enumerate(test_nat):
        w = stamp_fn(s, f"test-{i}".encode("utf-8"))
        if w is not None:
            test_wm.append(w)

    n_tr = min(len(train_nat), len(train_wm))
    n_te = min(len(test_nat), len(test_wm))
    kmer = KmerXGBoostDetector()
    kmer.fit(train_nat[:n_tr], train_wm[:n_tr])
    km = kmer.evaluate(test_nat[:n_te], test_wm[:n_te])
    out = {"kmer_auc": round(float(km["auc"]), 4), "kmer_acc": round(float(km["accuracy"]), 4), "n_train": n_tr, "n_test": n_te}

    if eval_cnn:
        cnn = CNNDetector()
        cnn.fit(train_nat[:n_tr], train_wm[:n_tr], epochs=5)
        cm = cnn.evaluate(test_nat[:n_te], test_wm[:n_te])
        out["cnn_auc"] = round(float(cm["auc"]), 4)
        out["cnn_acc"] = round(float(cm["accuracy"]), 4)
    return out


def _save_partial(results: Dict[str, dict]) -> None:
    out_path = ARTIFACTS_DIR / "phase5_experiments.json"
    out_path.write_text(json.dumps(results, indent=2), encoding="utf-8")


def _codon_optimize_attack(seq: str, ranking: Dict[str, List[str]], codon_table: dict, frac: float, seed: int) -> str:
    rng = random.Random(seed)
    codons = [seq[i * 3 : i * 3 + 3].upper() for i in range(len(seq) // 3)]
    eligible = [i for i, c in enumerate(codons) if codon_table.get(c, {}).get("amino_acid") in ranking and len(ranking[codon_table[c]["amino_acid"]]) >= 2]
    k = int(round(len(eligible) * frac))
    for idx in rng.sample(eligible, min(k, len(eligible))):
        aa = codon_table[codons[idx]]["amino_acid"]
        codons[idx] = ranking[aa][0]
    return "".join(codons)


def main() -> None:
    t0 = time.time()
    usage = load_codon_usage()
    dicodon_raw = json.loads((ARTIFACTS_DIR / "dicodon_ecoli.json").read_text(encoding="utf-8"))
    dicodon = dicodon_raw.get("transitions", dicodon_raw)
    nmc = NeuralFamilyModel.from_checkpoint(ARTIFACTS_DIR / "nmc" / "nmc.pt", codon_usage=usage)
    ranking = get_synonymous_map(usage)
    codon_table = usage["codon_table"]
    target_genes = _load_target_genes()

    train_seqs, _ = load_split_sequences("train", max_seqs=900)
    test_seqs, _ = load_split_sequences("test")
    # Filter sequences with enough eligible codons (>= 140) for clean M=64..192 experiments
    train_pool = [s for s in train_seqs if len(find_eligible_positions(s, usage)) >= 140][:300]
    test_pool = [s for s in test_seqs if len(find_eligible_positions(s, usage)) >= 140][:150]

    results: Dict[str, dict] = {}

    # ------------------------------------------------------------------
    # Phase 5A (Iter 26–30): DP-HEDGES & Sparse HEDGES
    # ------------------------------------------------------------------
    print("=== Phase 5A (Iter 26–30): DP-HEDGES & Sparse HEDGES ===")
    train_hedges = [s for s in train_seqs if len(find_eligible_positions(s, usage)) >= 210][:320]
    test_hedges = [s for s in test_seqs if len(find_eligible_positions(s, usage)) >= 210][:160]

    def _stamp_hedges(seq, key, dp_mode, max_c, gap, min_pos):
        try:
            fn = encode_dp_hedges_cds if dp_mode else encode_hedges_cds
            w, _ = fn(seq, CW_BITS, usage, key, max_carriers=max_c, min_gap=gap, min_codon_pos=min_pos)
            return w
        except Exception:
            return None

    configs_5a = [
        ("iter_26_sparse_hedges_M160", False, 160, 2, 0, 0.005, False),
        ("iter_27_dp_hedges_full", True, None, 1, 0, 0.005, False),
        ("iter_28_dp_hedges_M192_gap2", True, 192, 2, 0, 0.005, False),
        ("iter_29_dp_hedges_M160_gap2_01pct", True, 160, 2, 0, 0.001, True),
        ("iter_30_dp_hedges_M160_ramp15", True, 160, 2, 15, 0.005, True),
    ]
    for name, dp_m, max_c, gap, min_p, ir, do_cnn in configs_5a:
        indel_m = _eval_hedges_indel(target_genes, usage, dp_m, max_c, gap, min_p, ir, trials=30)
        warden_m = _eval_informed_warden(
            train_hedges, test_hedges,
            lambda s, k, dm=dp_m, mc=max_c, gp=gap, mp=min_p: _stamp_hedges(s, k, dm, mc, gp, mp),
            eval_cnn=do_cnn,
        )
        results[name] = {**indel_m, **warden_m}
        _save_partial(results)
        print(name, results[name], flush=True)

    # ------------------------------------------------------------------
    # Phase 5B (Iter 31–35): Combined C3+C4 DPE Stealth Grinding
    # ------------------------------------------------------------------
    print("=== Phase 5B (Iter 31–35): C3+C4 DPE Stealth (Kmer + CNN) ===")
    dpe_stream = CW_BITS * 4

    def _stamp_dpe(seq, key, mode, slack, gap, min_pos, hp_retry, motifs):
        try:
            elig = [p for p in find_eligible_positions(seq, usage) if p >= min_pos]
            carriers = select_spaced_carriers(elig, key, 64, min_gap=gap)
            if len(carriers) < 64:
                return None
            w, _, _ = embed_dpe(
                seq, dpe_stream, carriers, usage, key=key, mode=mode,
                slack_bits=slack, dicodon=dicodon,
                nmc_model=(nmc if mode == "neural" else None),
                min_codon_pos=min_pos, max_homopolymer_retry=hp_retry,
                avoid_forbidden_motifs=motifs,
            )
            return w
        except Exception:
            return None

    configs_5b = [
        ("iter_31_dpe_ctx_s1_gap2_c4", "context", 1, 2, 15, 4, True),
        ("iter_32_dpe_ctx_s2_gap2_c4", "context", 2, 2, 15, 4, True),
        ("iter_33_dpe_ctx_s3_gap3_c4", "context", 3, 3, 15, 4, True),
        ("iter_34_dpe_neu_s1_gap2_c4", "neural", 1, 2, 15, 4, True),
        ("iter_35_dpe_neu_s2_gap2_c4", "neural", 2, 2, 15, 4, True),
    ]
    for name, mode, slk, gap, mp, hpr, mot in configs_5b:
        warden_m = _eval_informed_warden(
            train_pool, test_pool,
            lambda s, k, m=mode, sl=slk, gp=gap, p=mp, hr=hpr, mt=mot: _stamp_dpe(s, k, m, sl, gp, p, hr, mt),
            eval_cnn=True,
        )
        results[name] = warden_m
        _save_partial(results)
        print(name, results[name], flush=True)

    # ------------------------------------------------------------------
    # Phase 5C (Iter 36–40): Codon-Optimization Attack Benchmark
    # ------------------------------------------------------------------
    print("=== Phase 5C (Iter 36–40): Codon-Optimization Attack ===")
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
                    tiled = [CW_BITS[i % 128] for i in range(len(elig))]
                    stamped, _ = embed_bits(seq, tiled, elig, usage)
                elif scheme in ("dpe_context", "dpe_neural"):
                    use_pos = elig[:256]
                    stamped, used_b, _ = embed_dpe(
                        seq, CW_BITS * 4, use_pos, usage, key=key,
                        mode=("neural" if scheme == "dpe_neural" else "context"),
                        dicodon=dicodon, nmc_model=(nmc if scheme == "dpe_neural" else None),
                    )
                else:
                    fn = encode_dp_hedges_cds if scheme == "dp_hedges" else encode_hedges_cds
                    stamped, carriers = fn(seq, CW_BITS, usage, key)
                for tr in range(10):
                    att = _codon_optimize_attack(stamped, ranking, codon_table, fr, seed=700 + tr)
                    if scheme == "helixsign":
                        bits_out, _ = extract_bits(att, elig, usage)
                        # majority vote over tiles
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
                    bit_sum += sum(1 for a, b in zip(dec_bits, CW_BITS) if a == b) / 128.0
                    if rs_decode_16_8(bits_to_bytes(dec_bits)) == PAYLOAD:
                        ok_cnt += 1
                    tot_cnt += 1
            frac_res[f"{int(fr*100)}pct"] = {
                "bit_recovery": round(bit_sum / max(1, tot_cnt), 4),
                "rs_recovery": round(ok_cnt / max(1, tot_cnt), 4),
            }
        results[iter_name] = frac_res
        _save_partial(results)
        print(iter_name, frac_res, flush=True)

    # ------------------------------------------------------------------
    # Phase 5D (Iter 41–45): DPE Block-Size Rate-Distortion Sweep
    # ------------------------------------------------------------------
    print("=== Phase 5D (Iter 41–45): DPE Block-Size Sweep ===")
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
                    seq, CW_BITS * 4, elig, usage, key=key, mode="context",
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
                    bit_accs.append(sum(1 for a, b in zip(dec_bits, CW_BITS) if a == b) / 128.0)
                    if rs_decode_16_8(bits_to_bytes(dec_bits)) == PAYLOAD:
                        rs_ok += 1
                else:
                    bit_accs.append(0.5)
                tot += 1
        results[name] = {
            "bit_recovery": round(sum(bit_accs) / max(1, len(bit_accs)), 4),
            "rs_recovery": round(rs_ok / max(1, tot), 4),
            "total": tot,
        }
        _save_partial(results)
        print(name, results[name], flush=True)

    # ------------------------------------------------------------------
    # Phase 5E (Iter 46–50): Wet-Lab Fitness Frontier & Multi-Host
    # ------------------------------------------------------------------
    print("=== Phase 5E (Iter 46–50): Wet-Lab Fitness & Multi-Host ===")
    fit_pool = test_pool[:100]
    for name, mode in [
        ("iter_46_fitness_helixsign", "helixsign"),
        ("iter_47_fitness_dpe_context_c4", "dpe_context_c4"),
        ("iter_48_fitness_dpe_neural_c4", "dpe_neural_c4"),
        ("iter_49_fitness_dp_hedges_ramp15", "dp_hedges_ramp15"),
    ]:
        dgc5, dhp5, dmot, dcai, nhp4 = [], [], [], [], []
        for i, seq in enumerate(fit_pool):
            key = f"fit-{i}".encode("utf-8")
            elig = find_eligible_positions(seq, usage)
            if mode == "helixsign":
                carriers = elig[:64]
                stamped, _ = embed_bits(seq, CW_BITS[:64], carriers, usage)
            elif mode == "dpe_context_c4":
                stamped = _stamp_dpe(seq, key, "context", 1, 2, 15, 4, True) or seq
            elif mode == "dpe_neural_c4":
                stamped = _stamp_dpe(seq, key, "neural", 1, 2, 15, 4, True) or seq
            else:
                stamped = _stamp_hedges(seq, key, True, 160, 2, 15) or seq

            m0 = mrna_5prime_metrics(seq)
            m1 = mrna_5prime_metrics(stamped)
            dgc5.append(abs(m1["gc5Prime"] - m0["gc5Prime"]))
            dhp5.append(max(0, m1["hairpinScore5Prime"] - m0["hairpinScore5Prime"]))
            f0 = count_forbidden_motifs(seq)["total"]
            f1 = count_forbidden_motifs(stamped)["total"]
            dmot.append(max(0, f1 - f0))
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
        _save_partial(results)
        print(name, results[name], flush=True)

    # Iter 50: Multi-host check (perturbed S. cerevisiae / H. sapiens-like usage tables)
    yeast_usage = json.loads(json.dumps(usage))
    for c, info in yeast_usage["codon_table"].items():
        # AT-rich bias typical of S. cerevisiae
        at_bonus = sum(1 for b in c if b in ("A", "T"))
        info["frequency"] = round(info["frequency"] * (1.0 + 0.35 * at_bonus), 6)
        info["rscu"] = round(info["rscu"] * (1.0 + 0.35 * at_bonus), 4)
    mh_ok = 0
    for gid, seq in target_genes.items():
        elig = find_eligible_positions(seq, yeast_usage)[:128]
        stamped, used_b, _ = embed_dpe(seq, CW_BITS * 2, elig, yeast_usage, key=b"yeast", mode="global")
        assert_protein_identity(seq, stamped)
        ext = extract_dpe(stamped, elig, yeast_usage, mode="global")
        if ext == (CW_BITS * 2)[:used_b]:
            mh_ok += 1
    results["iter_50_multihost_roundtrip"] = {
        "genes_tested": len(target_genes),
        "exact_roundtrip_and_protein_invariant": mh_ok,
    }
    print("iter_50_multihost_roundtrip", results["iter_50_multihost_roundtrip"])

    out_path = ARTIFACTS_DIR / "phase5_experiments.json"
    out_path.write_text(json.dumps(results, indent=2), encoding="utf-8")

    log_path = ARTIFACTS_DIR / "experiment_log.json"
    if log_path.exists():
        log_data = json.loads(log_path.read_text(encoding="utf-8"))
    else:
        log_data = {}
    log_data["phase5"] = results
    log_path.write_text(json.dumps(log_data, indent=2), encoding="utf-8")

    print(f"Done in {time.time() - t0:.1f}s -> {out_path}")


if __name__ == "__main__":
    main()
