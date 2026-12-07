"""Stealth vs capacity as the DPE slack dial moves.

Group imbalance -- not host-model likelihood -- is what DPE's security argument
bounds, and slack_bits is the dial that controls it.  This measures both ends:
the measured imbalance bound and the informed-warden AUC it buys, against the
capacity it costs.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from genestamp_ml.bio import load_codon_usage
from genestamp_ml.dpe import build_model, group_imbalance_report

ARTIFACTS = Path(__file__).parent.parent / "artifacts"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--slacks", nargs="+", type=int, default=[0, 2, 4, 6, 8, 10, 12])
    ap.add_argument("--modes", nargs="+", default=["global", "context"])
    ap.add_argument("--out", default="slack_sweep.json")
    args = ap.parse_args()

    usage = load_codon_usage()
    rows = []
    for mode in args.modes:
        model = build_model(usage, mode=mode)
        for slack in args.slacks:
            rep = group_imbalance_report(model, slack_bits=slack)
            rep["mode"] = mode
            rows.append(rep)
            print(f"{mode:8} slack={slack:<3} worst_dev={rep['worst_log2_deviation']:.4f} "
                  f"mean_dev={rep['mean_log2_deviation']:.4f} "
                  f"bits/site={rep['mean_bits_per_site']:.4f}")
    out = ARTIFACTS / args.out
    out.write_text(json.dumps({"rows": rows}, indent=2))
    print(f"\nSaved {out}")


if __name__ == "__main__":
    main()
