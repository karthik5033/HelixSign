"""
informed_warden.py — Kerckhoffs ("informed warden") steganalysis benchmark.

The stealth numbers in artifacts/eval_results.json train each detector on the
NAIVE watermark and then evaluate it on the HelixSign watermark.  That is a
mis-specified threat model: it measures distribution shift between two of our
own embedders, not stealth.  A real steganalytic adversary is assumed to know
the ALGORITHM and to hold stamped samples; only the KEY is secret
(Kerckhoffs's principle, as used throughout the steganalysis literature).

This script computes the full train-scheme x test-scheme AUC matrix, so the
diagonal is the informed warden (trained on the same scheme it is tested on)
and the off-diagonal reproduces the published, uninformed number.

Key independence: carrier positions and bit values are redrawn from different
seeds for the train, validation and test corpora, so the warden never sees the
key used to stamp the sequences it is scored on.

Usage:
    cd ml
    python training/informed_warden.py [--seeds 42 100 2026] [--skip-cnn]

Output:
    artifacts/informed_warden.json
"""
import sys
import json
import argparse
import statistics
from pathlib import Path
from typing import Dict, List, Sequence

sys.path.insert(0, str(Path(__file__).parent.parent))
sys.path.insert(0, str(Path(__file__).parent))

from genestamp_ml.bio import load_codon_usage
from genestamp_ml.detectors.kmer_detector import KmerXGBoostDetector
from genestamp_ml.detectors.cnn_detector import CNNDetector
from train_detector import (
    load_split_sequences,
    generate_naive_watermarked,
    generate_helixsign_watermarked,
)
from genestamp_ml.dpe import DpeError, embed_dpe
from genestamp_ml.embed import find_eligible_positions

ARTIFACTS_DIR = Path(__file__).parent.parent / "artifacts"

ALL_SCHEMES = ("naive", "helixsign", "dpe_global", "dpe_gene", "dpe_context",
               "dpe_neural")


def generate_dpe_watermarked(
    native_seqs: List[str],
    codon_usage: dict,
    seed: int,
    slack_bits: int,
    mode: str,
    n_carriers: int = 64,
) -> List[str]:
    """Stamp with the distribution-preserving embedder (genestamp_ml.dpe).

    Carrier positions and payload bits are random per sequence, and the key
    that picks the codon inside each group is random too, so the warden sees
    the scheme but never the key.
    """
    import random

    rng = random.Random(seed)
    out: List[str] = []
    for i, seq in enumerate(native_seqs):
        try:
            eligible = find_eligible_positions(seq, codon_usage)
            if len(eligible) < 16:
                out.append(seq)
                continue
            carriers = sorted(rng.sample(eligible, min(n_carriers, len(eligible))))
            bits = [rng.randint(0, 1) for _ in range(512)]
            key = bytes(rng.randrange(256) for _ in range(16))
            stamped, _used, _muts = embed_dpe(
                seq, bits, carriers, codon_usage, key=key,
                slack_bits=slack_bits, mode=mode)
            out.append(stamped)
        except (DpeError, AssertionError, ValueError) as exc:
            print(f"  [warn] dpe failed for seq #{i}: {exc}; using original.")
            out.append(seq)
    return out


def _stamp_corpus(
    seqs: List[str], codon_usage: dict, seed: int,
    schemes: Sequence[str], slack_bits: int, n_carriers: int = 64,
) -> Dict[str, List[str]]:
    """Stamp *seqs* with every requested scheme under one key seed."""
    makers = {
        "naive": lambda: generate_naive_watermarked(seqs, codon_usage, seed=seed),
        "helixsign": lambda: generate_helixsign_watermarked(seqs, codon_usage, seed=seed + 1),
        "dpe_global": lambda: generate_dpe_watermarked(
            seqs, codon_usage, seed + 2, slack_bits, mode="global",
            n_carriers=n_carriers),
        "dpe_gene": lambda: generate_dpe_watermarked(
            seqs, codon_usage, seed + 3, slack_bits, mode="gene",
            n_carriers=n_carriers),
        "dpe_context": lambda: generate_dpe_watermarked(
            seqs, codon_usage, seed + 4, slack_bits, mode="context",
            n_carriers=n_carriers),
        "dpe_neural": lambda: generate_dpe_watermarked(
            seqs, codon_usage, seed + 5, slack_bits, mode="neural",
            n_carriers=n_carriers),
    }
    return {name: makers[name]() for name in schemes}


def run_one_seed(
    seed: int,
    train_seqs: List[str],
    test_seqs: List[str],
    codon_usage: dict,
    schemes: Sequence[str],
    slack_bits: int,
    n_carriers: int = 64,
    skip_cnn: bool = False,
) -> dict:
    print(f"\n  --- Seed {seed} ---")

    # Distinct key seeds for train vs test: the warden gets samples, not the key.
    train_key, test_key = seed, seed + 500
    assert train_key != test_key, "train and test must use different watermark keys"

    train_wm = _stamp_corpus(train_seqs, codon_usage, train_key, schemes,
                             slack_bits, n_carriers)
    test_wm = _stamp_corpus(test_seqs, codon_usage, test_key, schemes,
                            slack_bits, n_carriers)

    results: dict = {}

    print("    [1/2] k-mer XGBoost warden...")
    results["kmer_detector"] = _warden_matrix(
        lambda: KmerXGBoostDetector(),
        lambda det, nat, wm: det.fit(nat, wm),
        train_seqs, test_seqs, train_wm, test_wm, schemes,
    )

    if skip_cnn:
        print("    [2/2] 1D CNN warden... SKIPPED (--skip-cnn)")
    else:
        print("    [2/2] 1D CNN warden...")
        results["cnn_detector"] = _warden_matrix(
            lambda: CNNDetector(),
            lambda det, nat, wm: det.fit(nat, wm, epochs=15),
            train_seqs, test_seqs, train_wm, test_wm, schemes,
        )

    return results


def _warden_matrix(
    make_detector,
    fit_detector,
    train_seqs: List[str],
    test_seqs: List[str],
    train_wm: Dict[str, List[str]],
    test_wm: Dict[str, List[str]],
    schemes: Sequence[str],
) -> dict:
    """Train one detector per scheme; score each against every scheme."""
    matrix: dict = {}
    for trained_on in schemes:
        det = make_detector()
        fit_detector(det, train_seqs, train_wm[trained_on])
        row = {}
        for tested_on in schemes:
            ev = det.evaluate(test_seqs, test_wm[tested_on])
            row[tested_on] = ev
            tag = "INFORMED" if trained_on == tested_on else "uninformed"
            print(f"      train={trained_on:<10} test={tested_on:<10} "
                  f"AUC={ev['auc']:.4f}  [{tag}]")
        matrix[trained_on] = row
    return matrix


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--seeds", nargs="+", type=int, default=[42, 100, 2026])
    ap.add_argument("--max-train", type=int, default=2400)
    ap.add_argument("--skip-cnn", action="store_true",
                    help="k-mer warden only (much faster).")
    ap.add_argument("--schemes", nargs="+", default=list(ALL_SCHEMES),
                    choices=list(ALL_SCHEMES))
    ap.add_argument("--slack-bits", type=int, default=6,
                    help="DPE stealth/capacity dial (default 6).")
    ap.add_argument("--carriers", type=int, default=64,
                    help="Carrier sites per sequence for DPE schemes.")
    ap.add_argument("--out", default="informed_warden.json",
                    help="Filename inside artifacts/.")
    args = ap.parse_args()

    print("=== Informed-Warden (Kerckhoffs) Steganalysis Benchmark ===")
    print(f"Seeds: {args.seeds}")

    codon_usage = load_codon_usage()
    train_seqs, train_ids = load_split_sequences("train", max_seqs=args.max_train)
    test_seqs, test_ids = load_split_sequences("test")

    overlap = set(train_ids) & set(test_ids)
    assert not overlap, f"train/test gene overlap: {sorted(overlap)[:5]}"
    print(f"  Train: {len(train_seqs)}  Test: {len(test_seqs)}  (no gene overlap)")

    per_seed = []
    for seed in args.seeds:
        per_seed.append({"seed": seed, **run_one_seed(
            seed, train_seqs, test_seqs, codon_usage,
            args.schemes, args.slack_bits, args.carriers,
            skip_cnn=args.skip_cnn)})

    def agg(detector: str, trained_on: str, tested_on: str):
        vals = [r[detector][trained_on][tested_on]["auc"]
                for r in per_seed if detector in r]
        if not vals:
            return None
        return {
            "mean": statistics.mean(vals),
            "std": statistics.stdev(vals) if len(vals) > 1 else None,
            "n_seeds": len(vals),
        }

    summary = {
        "benchmark": "informed-warden (Kerckhoffs) steganalysis",
        "threat_model": (
            "Adversary knows the embedding algorithm and holds stamped samples; "
            "only the key (carrier positions + payload bits) is secret. Detectors "
            "are trained on the same scheme they are evaluated on, with a "
            "different watermark key and disjoint genes."
        ),
        "seeds": args.seeds,
        "schemes": args.schemes,
        "dpe_slack_bits": args.slack_bits,
        "n_carriers": args.carriers,
        "train_count": len(train_seqs),
        "test_count": len(test_seqs),
        "per_seed": per_seed,
        "aggregate": {
            det: {
                f"train_{a}__test_{b}": agg(det, a, b)
                for a in args.schemes for b in args.schemes
            }
            for det in (["kmer_detector"] if args.skip_cnn
                        else ["kmer_detector", "cnn_detector"])
        },
    }

    print("\n=== Aggregate AUC (mean over seeds) ===")
    for det, rows in summary["aggregate"].items():
        print(f"  {det}")
        for cell, val in rows.items():
            if val is None:
                continue
            std = f" ± {val['std']:.4f}" if val["std"] is not None else ""
            a, b = cell.replace("train_", "").split("__test_")
            tag = "INFORMED" if a == b else "uninformed"
            print(f"    {cell:<36} {val['mean']:.4f}{std}  [{tag}]")

    ARTIFACTS_DIR.mkdir(exist_ok=True)
    out = ARTIFACTS_DIR / args.out
    with open(out, "w") as fh:
        json.dump(summary, fh, indent=2)
    print(f"\nResults saved to {out}")


if __name__ == "__main__":
    main()
