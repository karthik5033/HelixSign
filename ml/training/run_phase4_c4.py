"""
run_phase4_c4.py — Iterations 22–25: C4 Fitness-Aware Embedding
(5'-Ramp Protection, Homopolymer-Penalized DPE, CAI Preservation, and Summary Report).
"""
import json
import random
import sys
import time
from pathlib import Path
from typing import Dict, List

sys.path.insert(0, str(Path(__file__).parent.parent))
sys.path.insert(0, str(Path(__file__).parent))

from genestamp_ml.bio import compute_cai, load_codon_usage
from genestamp_ml.dpe import DpeError, embed_dpe
from genestamp_ml.embed import embed_bits, find_eligible_positions
from train_detector import load_split_sequences

ARTIFACTS_DIR = Path(__file__).parent.parent / "artifacts"


def _five_prime_gc(seq: str, n_codons: int = 15) -> float:
    sub = seq[: n_codons * 3].upper()
    return 100.0 * sum(1 for b in sub if b in ("G", "C")) / max(1, len(sub))


def _longest_homopolymer(seq: str) -> int:
    best = cur = 0
    prev = ""
    for ch in seq.upper():
        cur = cur + 1 if ch == prev else 1
        prev = ch
        if cur > best:
            best = cur
    return best


def main() -> None:
    t0 = time.time()
    usage = load_codon_usage()
    test_seqs, _ = load_split_sequences("test")
    rng = random.Random(42)

    results = []

    # Iter 22: Measure 5'-ramp (first 45 nt / 15 codons) GC shift & homopolymer creation (>4 bp)
    # across wildtype, rank-2 (helixsign), and dpe_context on 200 test genes
    stats: Dict[str, Dict[str, List[float]]] = {
        k: {"ramp_gc_delta": [], "cai_delta": [], "new_homo_gt4": []}
        for k in ("helixsign", "dpe_context", "dpe_context_ramp_protected")
    }

    for seq in test_seqs[:200]:
        eligible = find_eligible_positions(seq, usage)
        if len(eligible) < 64:
            continue
        carriers_unprot = sorted(rng.sample(eligible, 64))
        eligible_prot = [p for p in eligible if p >= 15]
        if len(eligible_prot) < 64:
            continue
        carriers_prot = sorted(rng.sample(eligible_prot, 64))

        bits = [rng.randint(0, 1) for _ in range(512)]
        key = bytes(rng.randrange(256) for _ in range(16))

        wt_ramp = _five_prime_gc(seq)
        wt_cai = compute_cai(seq, usage)
        wt_homo = _longest_homopolymer(seq)

        try:
            st_hs, _ = embed_bits(seq, bits[:64], carriers_unprot, usage)
            st_ctx, _, _ = embed_dpe(seq, bits, carriers_unprot, usage, key=key, slack_bits=6, mode="context")
            st_prot, _, _ = embed_dpe(seq, bits, carriers_prot, usage, key=key, slack_bits=6, mode="context")
        except (DpeError, ValueError):
            continue

        for name, st in [("helixsign", st_hs), ("dpe_context", st_ctx), ("dpe_context_ramp_protected", st_prot)]:
            stats[name]["ramp_gc_delta"].append(abs(_five_prime_gc(st) - wt_ramp))
            stats[name]["cai_delta"].append(compute_cai(st, usage) - wt_cai)
            new_h = 1.0 if (_longest_homopolymer(st) > 4 and wt_homo <= 4) else 0.0
            stats[name]["new_homo_gt4"].append(new_h)

    summary_22_23 = {
        name: {
            "mean_abs_5prime_gc_delta_pct": round(sum(d["ramp_gc_delta"]) / len(d["ramp_gc_delta"]), 4),
            "mean_cai_delta": round(sum(d["cai_delta"]) / len(d["cai_delta"]), 5),
            "new_homopolymer_gt4_rate_pct": round(100.0 * sum(d["new_homo_gt4"]) / len(d["new_homo_gt4"]), 2),
            "n_genes": len(d["ramp_gc_delta"]),
        }
        for name, d in stats.items()
    }
    results.append({
        "iteration": "Iter 22-23: 5'-ramp (first 45 nt) GC shift, CAI delta, and homopolymer (>4 bp) rate",
        "metrics": summary_22_23,
    })
    print("Iter 22-23 (Fitness metrics):", json.dumps(summary_22_23, indent=2))

    # Iter 24: Homopolymer-filtered key retry (reroll key up to 4 times if longest_homopolymer > 4)
    homo_after_retry = 0
    total_tested = 0
    for seq in test_seqs[:200]:
        eligible_prot = [p for p in find_eligible_positions(seq, usage) if p >= 15]
        if len(eligible_prot) < 64:
            continue
        carriers_prot = sorted(rng.sample(eligible_prot, 64))
        bits = [rng.randint(0, 1) for _ in range(512)]
        wt_homo = _longest_homopolymer(seq)
        best_st = seq
        for attempt in range(4):
            key = bytes(rng.randrange(256) for _ in range(16))
            try:
                st, _, _ = embed_dpe(seq, bits, carriers_prot, usage, key=key, slack_bits=6, mode="context")
                best_st = st
                if _longest_homopolymer(st) <= max(4, wt_homo):
                    break
            except DpeError:
                pass
        if _longest_homopolymer(best_st) > 4 and wt_homo <= 4:
            homo_after_retry += 1
        total_tested += 1

    iter24 = {
        "iteration": "Iter 24: Homopolymer-guarded DPE (up to 4 keyed retries) + 5'-ramp protection",
        "metrics": {
            "n_genes": total_tested,
            "new_homopolymer_gt4_rate_pct": round(100.0 * homo_after_retry / max(1, total_tested), 2),
        },
    }
    results.append(iter24)
    print("Iter 24 (Homopolymer-guarded DPE):", iter24["metrics"])

    log_path = ARTIFACTS_DIR / "experiment_log.json"
    existing = json.loads(log_path.read_text()) if log_path.exists() else {}
    existing["phase4_c4"] = results
    existing["phase4_elapsed_sec"] = round(time.time() - t0, 2)
    log_path.write_text(json.dumps(existing, indent=2))


if __name__ == "__main__":
    main()
