"""Regenerate contracts/codon_ranking.json, the one codon ranking both the
TypeScript backend and the Python ML service read. Codons are ordered by RSCU
(highest first) from ml/data/codon_usage_ecoli.json; rank 0 => bit 0, rank 1 => bit 1.

Run: python ml/scripts/build_codon_ranking.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
usage = json.loads((ROOT / "ml/data/codon_usage_ecoli.json").read_text(encoding="utf-8"))
table = usage["codon_table"]
groups = dict(usage["synonymous_groups"])
groups.setdefault("*", ["TAA", "TAG", "TGA"])
ranking = {
    aa: sorted(codons, key=lambda c: (-table.get(c, {}).get("rscu", 0.0), c))
    for aa, codons in sorted(groups.items())
}
out = {
    "source": "ml/data/codon_usage_ecoli.json (E. coli K-12 MG1655), codons by RSCU descending",
    "eligible_amino_acids": sorted(usage["eligible_amino_acids"]),
    "ranking": ranking,
}
(ROOT / "contracts/codon_ranking.json").write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
print(f"wrote {len(ranking)} amino acids, {len(out['eligible_amino_acids'])} eligible")
