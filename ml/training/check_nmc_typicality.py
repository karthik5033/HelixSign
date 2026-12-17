"""
check_nmc_typicality.py — Test C3 hypothesis on NMC checkpoint (artifacts/nmc/nmc.pt).

Compares NMC's predicted conditional log2-probabilities (and surprisal in bits)
at carrier sites vs. non-carrier sites vs. natural (wildtype) codons across
the held-out test split, for:
  - wildtype (natural codons at carrier positions)
  - dpe_neural (NMC-DPE)
  - dpe_context (dicodon DPE)
  - dpe_global (global DPE)
  - helixsign (rank-2 RSCU)

Saves summary statistics to ml/artifacts/nmc_typicality.json.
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

from sklearn.metrics import roc_auc_score

from genestamp_ml.bio import load_codon_usage
from genestamp_ml.dpe import embed_dpe
from genestamp_ml.embed import embed_bits, find_eligible_positions
from genestamp_ml.nmc import NeuralFamilyModel
from train_detector import load_split_sequences

ARTIFACTS_DIR = Path(__file__).parent.parent / "artifacts"


def _site_stats(
    nmc: NeuralFamilyModel,
    seq: str,
    positions: List[int],
) -> Dict[str, List[float]]:
    codons = [seq[i * 3 : i * 3 + 3] for i in range(len(seq) // 3)]
    nmc.predict_gene(codons, positions)
    surprisals: List[float] = []
    probs: List[float] = []
    top1_hits: List[float] = []
    ranks: List[float] = []

    for pos in positions:
        obs = codons[pos].upper()
        fam = nmc._cache.get(pos)
        if not fam:
            continue
        prob_map = dict(fam)
        p = max(1e-9, prob_map.get(obs, 1e-9))
        sorted_codons = [c for c, _ in sorted(fam, key=lambda kv: (-kv[1], kv[0]))]
        rank = sorted_codons.index(obs) if obs in sorted_codons else len(sorted_codons) - 1
        surprisals.append(-math.log2(p))
        probs.append(p)
        top1_hits.append(1.0 if rank == 0 else 0.0)
        ranks.append(float(rank))

    return {
        "surprisal": surprisals,
        "prob": probs,
        "top1": top1_hits,
        "rank": ranks,
    }


def _summarize(vals: List[float]) -> Dict[str, float]:
    n = len(vals)
    if n == 0:
        return {"mean": 0.0, "std": 0.0, "n": 0}
    mean = sum(vals) / n
    var = sum((x - mean) ** 2 for x in vals) / n
    return {"mean": round(mean, 5), "std": round(math.sqrt(var), 5), "n": n}


def main() -> None:
    t0 = time.time()
    codon_usage = load_codon_usage()
    nmc = NeuralFamilyModel.from_checkpoint(ARTIFACTS_DIR / "nmc" / "nmc.pt", codon_usage=codon_usage)
    test_seqs, _ = load_split_sequences("test")

    rng = random.Random(42)
    n_carriers = 64

    schemes = ("wildtype", "dpe_neural", "dpe_context", "dpe_global", "helixsign", "non_carrier_wildtype")
    per_site: Dict[str, Dict[str, List[float]]] = {
        s: {"surprisal": [], "prob": [], "top1": [], "rank": []} for s in schemes
    }
    per_gene_mean_surprisal: Dict[str, List[float]] = {s: [] for s in schemes}

    used_genes = 0
    for seq in test_seqs:
        eligible = find_eligible_positions(seq, codon_usage)
        if len(eligible) < n_carriers + 16:
            continue
        used_genes += 1
        carriers = sorted(rng.sample(eligible, n_carriers))
        non_carriers = [p for p in eligible if p not in set(carriers)]
        nc_sample = sorted(rng.sample(non_carriers, min(n_carriers, len(non_carriers))))

        bits = [rng.randint(0, 1) for _ in range(512)]
        key = bytes(rng.randrange(256) for _ in range(16))

        stamped_neural, _, _ = embed_dpe(seq, bits, carriers, codon_usage, key=key, slack_bits=6, mode="neural")
        stamped_ctx, _, _ = embed_dpe(seq, bits, carriers, codon_usage, key=key, slack_bits=6, mode="context")
        stamped_glob, _, _ = embed_dpe(seq, bits, carriers, codon_usage, key=key, slack_bits=6, mode="global")
        stamped_hs, _ = embed_bits(seq, bits[:n_carriers], carriers, codon_usage)

        targets = {
            "wildtype": (seq, carriers),
            "dpe_neural": (stamped_neural, carriers),
            "dpe_context": (stamped_ctx, carriers),
            "dpe_global": (stamped_glob, carriers),
            "helixsign": (stamped_hs, carriers),
            "non_carrier_wildtype": (seq, nc_sample),
        }

        for name, (target_seq, pos_list) in targets.items():
            st = _site_stats(nmc, target_seq, pos_list)
            for k in ("surprisal", "prob", "top1", "rank"):
                per_site[name][k].extend(st[k])
            if st["surprisal"]:
                per_gene_mean_surprisal[name].append(sum(st["surprisal"]) / len(st["surprisal"]))

    # Single-feature AUC: can mean carrier surprisal alone distinguish scheme from wildtype?
    wt_scores = per_gene_mean_surprisal["wildtype"]
    surprisal_aucs: Dict[str, float] = {}
    for name in ("dpe_neural", "dpe_context", "dpe_global", "helixsign"):
        sc_scores = per_gene_mean_surprisal[name]
        y = [0] * len(wt_scores) + [1] * len(sc_scores)
        # Check both directions (lower surprisal = more typical, or higher surprisal = less typical)
        auc_low = roc_auc_score(y, [-x for x in wt_scores] + [-x for x in sc_scores])
        auc_high = roc_auc_score(y, wt_scores + sc_scores)
        surprisal_aucs[name] = round(float(max(auc_low, auc_high)), 4)

    report = {
        "n_genes": used_genes,
        "n_carriers": n_carriers,
        "elapsed_sec": round(time.time() - t0, 2),
        "per_site": {
            name: {k: _summarize(v) for k, v in metrics.items()}
            for name, metrics in per_site.items()
        },
        "per_gene_mean_surprisal": {
            name: _summarize(vals) for name, vals in per_gene_mean_surprisal.items()
        },
        "surprisal_only_auc_vs_wildtype": surprisal_aucs,
    }

    out_path = ARTIFACTS_DIR / "nmc_typicality.json"
    with open(out_path, "w") as fh:
        json.dump(report, fh, indent=2)

    print(f"NMC Typicality Analysis ({used_genes} test genes, M={n_carriers}) in {report['elapsed_sec']}s:")
    for name in schemes:
        s = report["per_site"][name]["surprisal"]["mean"]
        p = report["per_site"][name]["prob"]["mean"]
        t1 = report["per_site"][name]["top1"]["mean"]
        rk = report["per_site"][name]["rank"]["mean"]
        print(f"  {name:22s}: surprisal={s:.4f} bits | prob={p:.4f} | top1={t1:.4f} | rank={rk:.4f}")
    print("  1-feature surprisal AUC vs wildtype:", surprisal_aucs)


if __name__ == "__main__":
    main()
