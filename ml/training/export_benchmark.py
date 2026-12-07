"""
export_benchmark.py — Freeze the steganalysis results into a shipped data file.

The deployed app has no Python service, so it cannot compute these numbers at
request time -- and it should not pretend to.  This script reduces the raw
artifacts to one small JSON that the backend and frontend read directly, so the
figures a user sees in the UI are the same ones the benchmark produced.

Reads:
    artifacts/informed_warden_full.json   (train-scheme x test-scheme AUC)
    artifacts/sweep_*.json                (capacity vs detectability)
Writes:
    backend/data/benchmark.json
    frontend/public/benchmark.json

Usage:
    cd ml
    python training/export_benchmark.py
"""
import json
import re
import sys
from datetime import date
from pathlib import Path

ML_ROOT = Path(__file__).parent.parent
REPO_ROOT = ML_ROOT.parent
ARTIFACTS = ML_ROOT / "artifacts"

TARGETS = (
    REPO_ROOT / "backend" / "data" / "benchmark.json",
    REPO_ROOT / "frontend" / "public" / "benchmark.json",
)

# Human-readable name and one-line description per embedder.
SCHEME_LABELS = {
    "naive": ("Naive (least-frequent codon)",
              "Deliberately detectable control: always picks the rarest synonymous codon."),
    "helixsign": ("Rank-2 RSCU (original HelixSign)",
                  "Bit 0 to the most frequent synonymous codon, bit 1 to the second most frequent."),
    "dpe_global": ("DPE, genome-wide model",
                   "Samples carrier codons to match genome-wide codon usage."),
    "dpe_gene": ("DPE, gene-conditional model",
                 "Matches this gene's own codon usage, counted at non-carrier sites."),
    "dpe_context": ("DPE, codon-context model",
                    "Also matches P(codon | previous codon) from the host dicodon table."),
}


def _load(path: Path) -> dict:
    with open(path) as fh:
        return json.load(fh)


def _matrix(data: dict) -> list:
    """Per-scheme informed (diagonal) and uninformed (off-diagonal) AUCs."""
    schemes = data.get("schemes") or ["naive", "helixsign"]
    rows = []
    for scheme in schemes:
        label, desc = SCHEME_LABELS.get(scheme, (scheme, ""))
        row = {"scheme": scheme, "label": label, "description": desc}
        for det in ("kmer_detector", "cnn_detector"):
            agg = data.get("aggregate", {}).get(det, {})
            informed = agg.get(f"train_{scheme}__test_{scheme}")
            # The mis-specified comparison the original repo reported: a
            # detector trained on a *different* scheme.
            others = [agg.get(f"train_{o}__test_{scheme}")
                      for o in schemes if o != scheme]
            others = [o for o in others if o]
            key = "kmer" if det == "kmer_detector" else "cnn"
            row[key] = {
                "informedAuc": round(informed["mean"], 4) if informed else None,
                "informedStd": (round(informed["std"], 4)
                                if informed and informed.get("std") else None),
                "uninformedAucBest": (round(max(o["mean"] for o in others), 4)
                                      if others else None),
            }
        rows.append(row)
    return rows


def _sweep() -> list:
    """Detectability as a function of how many carrier sites are used."""
    points = []
    for path in sorted(ARTIFACTS.glob("sweep_*.json")):
        m = re.search(r"sweep_(\d+)\.json$", path.name)
        if not m:
            continue
        data = _load(path)
        agg = data.get("aggregate", {}).get("kmer_detector", {})
        cell = agg.get("train_dpe_context__test_dpe_context")
        if not cell:
            continue
        carriers = int(m.group(1))
        points.append({
            "carrierSites": carriers,
            "informedAuc": round(cell["mean"], 4),
            "slackBits": data.get("dpe_slack_bits"),
        })
    return sorted(points, key=lambda p: p["carrierSites"])


def main() -> None:
    full = ARTIFACTS / "informed_warden_full.json"
    fallback = ARTIFACTS / "informed_warden.json"
    source = full if full.exists() else fallback
    if not source.exists():
        sys.exit("No informed_warden artifact found; run training/informed_warden.py first.")

    data = _load(source)
    sweep = _sweep()

    out = {
        "generated": date.today().isoformat(),
        "source": source.name,
        "threatModel": data.get("threat_model", ""),
        "corpus": {
            "host": "Escherichia coli K-12",
            "trainGenes": data.get("train_count"),
            "testGenes": data.get("test_count"),
            "seeds": data.get("seeds"),
            "partitioning": "gene-level; test genes never seen in training",
        },
        "detectors": [
            {"id": "kmer", "label": "k-mer XGBoost"},
            {"id": "cnn", "label": "1D CNN"},
        ],
        "schemes": _matrix(data),
        "capacityStealthFrontier": {
            "note": (
                "Informed k-mer warden against the codon-context DPE, varying how "
                "many carrier sites a gene uses. Detectability rises with payload "
                "size: this is the capacity/stealth frontier."
            ),
            "bitsPerSiteApprox": 0.46,
            "points": sweep,
        },
        "caveats": [
            "AUC is a property of a corpus, not of a single sequence; there is no "
            "per-request stealth AUC.",
            "Each detector is trained on the same scheme it is scored against, with "
            "a different watermark key and disjoint genes (informed-warden model).",
            "Stealth here means statistical indistinguishability only. The biological "
            "cost of the substitutions (mRNA folding, tRNA adaptation, expression) is "
            "not measured yet.",
        ],
    }

    for target in TARGETS:
        target.parent.mkdir(parents=True, exist_ok=True)
        with open(target, "w") as fh:
            json.dump(out, fh, indent=2)
        print(f"  wrote {target.relative_to(REPO_ROOT)}")

    print(f"  {len(out['schemes'])} schemes, {len(sweep)} frontier points")


if __name__ == "__main__":
    main()
