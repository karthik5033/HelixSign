"""
build_dicodon.py — Count codon-pair (dicodon) usage of the host genome.

Matching a host's per-amino-acid codon frequencies is not enough to hide a
watermark: a k-mer detector reads codon *context*, so an embedder that gets
every marginal right can still break the correlation between neighbouring
codons.  This script counts P(codon | previous codon) over the TRAIN split
only -- test genes never contribute -- so that genestamp_ml.dpe can condition
on context.

The table is a public property of the host genome, not a secret: the encoder
and decoder both load it.

Usage:
    cd ml
    python training/build_dicodon.py

Output:
    artifacts/dicodon_ecoli.json
"""
import json
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
sys.path.insert(0, str(Path(__file__).parent))

from train_detector import load_split_sequences

ARTIFACTS_DIR = Path(__file__).parent.parent / "artifacts"


def main() -> None:
    seqs, ids = load_split_sequences("train")
    print(f"Counting dicodons over {len(seqs)} training genes...")

    counts: dict = defaultdict(lambda: defaultdict(int))
    total = 0
    for seq in seqs:
        codons = [seq[i:i + 3] for i in range(0, len(seq) - len(seq) % 3, 3)]
        for prev, cur in zip(codons, codons[1:]):
            if len(prev) == 3 and len(cur) == 3:
                counts[prev][cur] += 1
                total += 1

    out = {
        "source": "E. coli K-12 train split",
        "n_genes": len(seqs),
        "n_pairs": total,
        "counts": {prev: dict(inner) for prev, inner in counts.items()},
    }
    ARTIFACTS_DIR.mkdir(exist_ok=True)
    path = ARTIFACTS_DIR / "dicodon_ecoli.json"
    with open(path, "w") as fh:
        json.dump(out, fh)
    print(f"  {total} codon pairs over {len(counts)} contexts -> {path}")


if __name__ == "__main__":
    main()
