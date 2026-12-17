"""
run_phase3_c3.py — Iterations 16–21: C3 NMC Typicality, Dicodon-Chaining Diagnosis,
Spaced Carriers (min_gap >= 2), and Hybrid NMC+Dicodon Reweighting.
"""
import json
import math
import random
import sys
import time
from pathlib import Path
from typing import Dict, List

sys.path.insert(0, str(Path(__file__).parent.parent))
sys.path.insert(0, str(Path(__file__).parent))

from genestamp_ml.bio import load_codon_usage
from genestamp_ml.detectors.kmer_detector import KmerXGBoostDetector
from genestamp_ml.dpe import DpeError, embed_dpe
from genestamp_ml.embed import find_eligible_positions
from genestamp_ml.nmc import NeuralFamilyModel
from train_detector import load_split_sequences

ARTIFACTS_DIR = Path(__file__).parent.parent / "artifacts"


def _spaced_sample(eligible: List[int], k: int, min_gap: int, rng: random.Random) -> List[int]:
    """Select k carriers with minimum codon spacing >= min_gap."""
    pool = list(eligible)
    rng.shuffle(pool)
    chosen: List[int] = []
    for p in pool:
        if all(abs(p - c) >= min_gap for c in chosen):
            chosen.append(p)
            if len(chosen) == k:
                break
    return sorted(chosen)


def main() -> None:
    t0 = time.time()
    usage = load_codon_usage()
    dicodon_raw = json.loads((ARTIFACTS_DIR / "dicodon_ecoli.json").read_text())
    dicodon = dicodon_raw.get("transitions", dicodon_raw)
    nmc = NeuralFamilyModel.from_checkpoint(ARTIFACTS_DIR / "nmc" / "nmc.pt", codon_usage=usage)
    train_seqs, _ = load_split_sequences("train", max_seqs=1000)
    val_seqs, _ = load_split_sequences("validation", max_seqs=200)
    test_seqs, _ = load_split_sequences("test")

    results = []

    # Iter 16: Load nmc_typicality.json summary
    typ_path = ARTIFACTS_DIR / "nmc_typicality.json"
    if typ_path.exists():
        typ = json.loads(typ_path.read_text())
        results.append({
            "iteration": "Iter 16: C3 per-site NMC surprisal (568 test genes, M=64)",
            "metrics": {
                "wildtype_bits": typ["per_site"]["wildtype"]["surprisal"]["mean"],
                "dpe_neural_bits": typ["per_site"]["dpe_neural"]["surprisal"]["mean"],
                "dpe_context_bits": typ["per_site"]["dpe_context"]["surprisal"]["mean"],
                "surprisal_1feat_auc_dpe_neural": typ["surprisal_only_auc_dpe_neural"] if "surprisal_only_auc_dpe_neural" in typ else typ["surprisal_only_auc_vs_wildtype"]["dpe_neural"],
            },
        })

    # Iter 17: Adjacent-carrier dicodon surprisal -log2 P_di(c_i | c_{i-1})
    rng = random.Random(42)
    adj_surprisal: Dict[str, List[float]] = {"wildtype": [], "dpe_neural": [], "dpe_context": []}
    for seq in test_seqs[:200]:
        eligible = find_eligible_positions(seq, usage)
        if len(eligible) < 64:
            continue
        # Pick 32 consecutive-eligible pairs to measure dicodon continuity
        carriers = sorted(rng.sample(eligible, 64))
        bits = [rng.randint(0, 1) for _ in range(512)]
        key = bytes(rng.randrange(256) for _ in range(16))
        try:
            st_n, _, _ = embed_dpe(seq, bits, carriers, usage, key=key, slack_bits=6, mode="neural")
            st_c, _, _ = embed_dpe(seq, bits, carriers, usage, key=key, slack_bits=6, mode="context")
        except DpeError:
            continue

        c_set = set(carriers)
        for name, target in [("wildtype", seq), ("dpe_neural", st_n), ("dpe_context", st_c)]:
            for pos in carriers:
                if pos == 0:
                    continue
                c_prev = target[(pos - 1) * 3 : pos * 3].upper()
                c_cur = target[pos * 3 : (pos + 1) * 3].upper()
                aa = usage.get("codon_table", {}).get(c_cur, {}).get("amino_acid", "")
                fam = usage.get("synonymous_groups", {}).get(aa, [])
                if len(fam) < 2:
                    continue
                row = dicodon.get(c_prev, {})
                counts = [max(1, int(row.get(c, 0))) for c in fam]
                tot = sum(counts)
                p = counts[fam.index(c_cur)] / tot
                adj_surprisal[name].append(-math.log2(p))

    iter17 = {
        "iteration": "Iter 17: Dicodon transition surprisal -log2 P_di(c_i | c_{i-1}) at carrier sites",
        "metrics": {k: round(sum(v) / len(v), 4) for k, v in adj_surprisal.items()},
    }
    results.append(iter17)
    print("Iter 17 (Dicodon surprisal):", iter17["metrics"])

    # Iter 18 & 20: Hybrid NMC + Dicodon Reweighting on 200 validation genes
    # P_hybrid(c | c_prev) \propto P_NMC(c) * (P_di(c | c_prev) / P_global(c))^beta
    global_p: Dict[str, float] = {}
    for aa, fam in usage.get("synonymous_groups", {}).items():
        if len(fam) < 2:
            continue
        cnts = [max(1, int(usage["codon_table"].get(c, {}).get("count", 0))) for c in fam]
        tot = sum(cnts)
        for c, n in zip(fam, cnts):
            global_p[c] = n / tot

    for beta in (0.0, 0.25, 0.5, 1.0):
        ce_list: List[float] = []
        vrng = random.Random(100)
        for seq in val_seqs:
            eligible = find_eligible_positions(seq, usage)
            if len(eligible) < 32:
                continue
            masked = sorted(vrng.sample(eligible, min(32, len(eligible))))
            codons = [seq[i * 3 : i * 3 + 3].upper() for i in range(len(seq) // 3)]
            nmc.predict_gene(codons, masked)
            for pos in masked:
                fam = nmc._cache.get(pos)
                if not fam:
                    continue
                obs = codons[pos]
                c_prev = codons[pos - 1] if pos > 0 else ""
                row = dicodon.get(c_prev, {})
                fam_codons = [c for c, _ in fam]
                di_cnts = [max(1, int(row.get(c, 0))) for c in fam_codons]
                di_tot = sum(di_cnts)
                weights = []
                for (c, p_nmc), d_cnt in zip(fam, di_cnts):
                    p_di = d_cnt / di_tot
                    p_gl = max(1e-6, global_p.get(c, 1e-6))
                    w = p_nmc * ((p_di / p_gl) ** beta)
                    weights.append(w)
                w_tot = sum(weights)
                probs = {c: w / w_tot for c, w in zip(fam_codons, weights)}
                ce_list.append(-math.log2(max(1e-9, probs.get(obs, 1e-9))))
        mean_ce = round(sum(ce_list) / len(ce_list), 4)
        results.append({"iteration": f"Iter 18/20: Hybrid NMC + Dicodon (beta={beta}) val cross-entropy", "metrics": {"beta": beta, "val_bits_per_site": mean_ce}})
        print(f"Hybrid NMC+Dicodon beta={beta}: val_bits_per_site={mean_ce}")

    # Iter 19 & 21: Spaced carriers (min_gap=2) for dpe_neural vs random carriers on informed k-mer AUC
    for label, min_gap in [("Iter 19: dpe_neural random M=64 k-mer AUC", 1), ("Iter 21: dpe_neural spaced (min_gap=2) M=64 k-mer AUC", 2)]:
        def stamp_neural(seqs: List[str], seed: int) -> List[str]:
            srng = random.Random(seed)
            out = []
            for s in seqs:
                eligible = find_eligible_positions(s, usage)
                carriers = _spaced_sample(eligible, 64, min_gap, srng)
                if len(carriers) < 64:
                    out.append(s)
                    continue
                bits = [srng.randint(0, 1) for _ in range(512)]
                key = bytes(srng.randrange(256) for _ in range(16))
                try:
                    st, _, _ = embed_dpe(s, bits, carriers, usage, key=key, slack_bits=6, mode="neural")
                    out.append(st)
                except DpeError:
                    out.append(s)
            return out

        tr_wm = stamp_neural(train_seqs, 42)
        te_wm = stamp_neural(test_seqs, 542)
        det = KmerXGBoostDetector()
        det.fit(train_seqs, tr_wm)
        ev = det.evaluate(test_seqs, te_wm)
        results.append({"iteration": label, "metrics": {"min_gap": min_gap, "kmer_auc": round(ev["auc"], 4), "accuracy": round(ev["accuracy"], 4)}})
        print(f"{label} -> AUC={ev['auc']:.4f}, acc={ev['accuracy']:.4f}")

    log_path = ARTIFACTS_DIR / "experiment_log.json"
    existing = json.loads(log_path.read_text()) if log_path.exists() else {}
    existing["phase3_c3"] = results
    existing["phase3_elapsed_sec"] = round(time.time() - t0, 2)
    log_path.write_text(json.dumps(existing, indent=2))


if __name__ == "__main__":
    main()
