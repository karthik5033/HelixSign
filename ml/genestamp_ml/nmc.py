"""
nmc.py — Neural Masked Codon (NMC) host model for Distribution-Preserving Embedding.

Why this exists
---------------
Count-table host models (``global``, ``gene``, ``context``) only capture
per-gene marginals or immediate dicodon transitions.  ``MaskedCodonModel`` is a
bidirectional Transformer encoder over a coding sequence's codon tokens, amino
acid identity, and codon position.  At inference time, every carrier position is
masked while all non-carrier codons remain visible.  Because DPE only rewrites
carrier positions, encoder and decoder observe the exact same unmasked context
and compute identical per-site synonymous distributions.

To prevent cross-device or cross-machine floating-point differences from
changing block-table outcome ordering or group assignments, every predicted
synonymous distribution is quantised to integer counts summing to 4096 (with a
floor of 1 per synonymous codon) and renormalised by dividing by 4096.0 (an
exact IEEE-754 power-of-two scaling).

Self-test: ``python -m genestamp_ml.nmc``
"""
import hashlib
import json
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Sequence, Tuple, Union

import torch
import torch.nn as nn

# Fixed vocabulary: 64 sense/stop DNA codons in alphabetical order + MASK + PAD.
CODONS: Tuple[str, ...] = tuple(
    a + b + c for a in "ACGT" for b in "ACGT" for c in "ACGT"
)
CODON_TO_ID: Dict[str, int] = {c: i for i, c in enumerate(CODONS)}
MASK_ID: int = 64
PAD_ID: int = 65
CODON_VOCAB_SIZE: int = 66

QUANT_TOTAL: int = 4096

DEFAULT_CODON_USAGE_PATH = (
    Path(__file__).resolve().parent.parent / "data" / "codon_usage_ecoli.json"
)
DEFAULT_CHECKPOINT_PATH = (
    Path(__file__).resolve().parent.parent / "artifacts" / "nmc" / "nmc.pt"
)

Family = List[Tuple[str, float]]


def _load_codon_usage_json(path: Path = DEFAULT_CODON_USAGE_PATH) -> dict:
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def _extract_codon_to_aa(codon_usage: Optional[dict]) -> Dict[str, str]:
    usage = codon_usage if codon_usage is not None else _load_codon_usage_json()
    codon_table = usage.get("codon_table", {})
    return {
        codon: str(entry["amino_acid"])
        for codon, entry in codon_table.items()
        if codon in CODON_TO_ID and "amino_acid" in entry
    }


def quantise_family_probs(
    codons: Sequence[str],
    probs: Sequence[float],
    total: int = QUANT_TOTAL,
) -> Family:
    """Quantise a synonymous family distribution to integer counts out of *total*.

    Each synonymous codon is guaranteed at least 1 count so no valid codon in
    the family becomes unreachable.  Remaining counts are allocated via largest
    remainder with deterministic tie-breaking, then divided by ``total`` (4096,
    a power of two so IEEE-754 division is exact).
    """
    k = len(codons)
    if k == 0:
        return []
    if k == 1:
        return [(codons[0], 1.0)]
    if total < k:
        raise ValueError(f"quantisation total ({total}) must be >= family size ({k})")

    clean = [max(0.0, float(p)) for p in probs]
    s = sum(clean)
    if s <= 0.0:
        clean = [1.0 / k] * k
    else:
        clean = [p / s for p in clean]

    remaining = total - k
    exact = [p * remaining for p in clean]
    floors = [int(x) for x in exact]
    counts = [1 + f for f in floors]
    deficit = total - sum(counts)
    if deficit > 0:
        order = sorted(
            range(k),
            key=lambda i: (exact[i] - floors[i], -i),
            reverse=True,
        )
        for idx in order[:deficit]:
            counts[idx] += 1

    inv_total = 1.0 / float(total)
    return [(c, cnt * inv_total) for c, cnt in zip(codons, counts)]


class MaskedCodonModel(nn.Module):
    """Bidirectional Transformer that predicts masked codons given protein + context."""

    def __init__(
        self,
        d_model: int = 192,
        n_layers: int = 4,
        n_heads: int = 6,
        dropout: float = 0.1,
        max_len: int = 1024,
        dim_feedforward: int = 768,
        codon_usage: Optional[dict] = None,
    ) -> None:
        super().__init__()
        self.d_model = d_model
        self.n_layers = n_layers
        self.n_heads = n_heads
        self.dropout = dropout
        self.max_len = max_len
        self.dim_feedforward = dim_feedforward

        self.codon_to_aa = _extract_codon_to_aa(codon_usage)
        self.aas: Tuple[str, ...] = tuple(sorted(set(self.codon_to_aa.values())))
        self.aa_to_id: Dict[str, int] = {aa: i for i, aa in enumerate(self.aas)}
        self.n_aa = len(self.aas)
        self.aa_pad_id = self.n_aa

        self.codon_emb = nn.Embedding(CODON_VOCAB_SIZE, d_model, padding_idx=PAD_ID)
        self.aa_emb = nn.Embedding(self.n_aa + 1, d_model, padding_idx=self.aa_pad_id)
        self.pos_emb = nn.Embedding(max_len, d_model)
        self.emb_dropout = nn.Dropout(dropout)

        encoder_layer = nn.TransformerEncoderLayer(
            d_model=d_model,
            nhead=n_heads,
            dim_feedforward=dim_feedforward,
            dropout=dropout,
            activation="gelu",
            batch_first=True,
            norm_first=True,
        )
        self.encoder = nn.TransformerEncoder(
            encoder_layer,
            num_layers=n_layers,
            enable_nested_tensor=False,
        )
        self.norm = nn.LayerNorm(d_model)
        self.head = nn.Linear(d_model, 64)

        # Restrict output logits to synonymous codons of the site's amino acid.
        # The PAD row stays at 0.0 so softmax never sees an all--inf row.
        aa_mask = torch.full((self.n_aa + 1, 64), float("-inf"), dtype=torch.float32)
        for aa_id, aa in enumerate(self.aas):
            for c_id, codon in enumerate(CODONS):
                if self.codon_to_aa.get(codon) == aa:
                    aa_mask[aa_id, c_id] = 0.0
        aa_mask[self.aa_pad_id, :] = 0.0
        self.register_buffer("aa_mask", aa_mask)

    def forward(
        self,
        codons: torch.Tensor,
        aas: torch.Tensor,
        pad: Optional[torch.Tensor] = None,
    ) -> torch.Tensor:
        """Compute synonymous-masked codon logits of shape ``(B, L, 64)``.

        Args:
            codons: Long tensor ``(B, L)`` with IDs in ``0..65``.
            aas: Long tensor ``(B, L)`` with amino acid IDs in ``0..n_aa``.
            pad: Optional bool tensor ``(B, L)``, ``True`` at padded positions.
        """
        seq_len = codons.size(1)
        if seq_len > self.max_len:
            raise ValueError(
                f"sequence length {seq_len} exceeds model max_len {self.max_len}"
            )
        if pad is None:
            pad = codons == PAD_ID

        pos = torch.arange(seq_len, device=codons.device).unsqueeze(0)
        x = self.codon_emb(codons) + self.aa_emb(aas) + self.pos_emb(pos)
        x = self.emb_dropout(x)
        x = self.encoder(x, src_key_padding_mask=pad)
        x = self.norm(x)
        logits = self.head(x)
        return logits + self.aa_mask[aas]

    def config_dict(self) -> Dict[str, Union[int, float]]:
        return {
            "d_model": self.d_model,
            "n_layers": self.n_layers,
            "n_heads": self.n_heads,
            "dropout": self.dropout,
            "max_len": self.max_len,
            "dim_feedforward": self.dim_feedforward,
        }


class NeuralFamilyModel:
    """DPE-compatible host model backed by a ``MaskedCodonModel``.

    Exposes ``families()``, ``size(aa)``, and ``family(aa, prev)`` just like
    ``dpe.CodonModel``.  Before coding a gene, :meth:`predict_gene` runs the
    network once with all carrier positions masked and caches the quantised
    per-position family distributions; ``dpe.py`` passes the codon index
    through ``prev`` to retrieve the distribution for that site.
    """

    def __init__(
        self,
        model: MaskedCodonModel,
        codon_usage: Optional[dict] = None,
        device: Optional[Union[str, torch.device]] = None,
    ) -> None:
        self.model = model
        self.device = (
            torch.device(device)
            if device is not None
            else next(model.parameters()).device
        )
        self.model.to(self.device)
        self.model.eval()

        usage = codon_usage if codon_usage is not None else _load_codon_usage_json()
        self.codon_usage = usage
        self.codon_table = usage.get("codon_table", {})
        groups = usage.get("synonymous_groups", {})

        # Fallback per-family distribution (same structure as dpe.global_family_dist).
        self.base: Dict[str, Family] = {}
        for aa in usage.get("eligible_amino_acids", []):
            codons = sorted(groups.get(aa, []))
            if len(codons) < 2:
                continue
            counts = [
                max(1, int(self.codon_table.get(c, {}).get("count", 0)))
                for c in codons
            ]
            total = float(sum(counts))
            self.base[aa] = [(c, n / total) for c, n in zip(codons, counts)]

        self._aa_codons: Dict[str, List[str]] = {
            aa: [c for c, _ in fam] for aa, fam in self.base.items()
        }
        self._aa_codon_ids: Dict[str, List[int]] = {
            aa: [CODON_TO_ID[c] for c in codons]
            for aa, codons in self._aa_codons.items()
        }
        self._cache: Dict[int, Family] = {}

    @classmethod
    def from_checkpoint(
        cls,
        path: Union[str, Path] = DEFAULT_CHECKPOINT_PATH,
        codon_usage: Optional[dict] = None,
        device: Optional[Union[str, torch.device]] = None,
    ) -> "NeuralFamilyModel":
        """Load a saved ``MaskedCodonModel`` checkpoint from disk."""
        ckpt = torch.load(Path(path), map_location="cpu", weights_only=True)
        cfg = ckpt.get("config", {})
        model = MaskedCodonModel(
            d_model=int(cfg.get("d_model", 192)),
            n_layers=int(cfg.get("n_layers", 4)),
            n_heads=int(cfg.get("n_heads", 6)),
            dropout=float(cfg.get("dropout", 0.1)),
            max_len=int(cfg.get("max_len", 1024)),
            dim_feedforward=int(cfg.get("dim_feedforward", 768)),
            codon_usage=codon_usage,
        )
        model.load_state_dict(ckpt["model_state_dict"])
        return cls(model, codon_usage=codon_usage, device=device)

    def families(self) -> Iterable[str]:
        return self.base.keys()

    def size(self, aa: str) -> int:
        return len(self.base[aa])

    def predict_gene(
        self,
        codons: Sequence[str],
        carrier_positions: Iterable[int],
    ) -> None:
        """Mask all *carrier_positions*, run the model, and cache quantised families."""
        self._cache.clear()
        num_codons = len(codons)
        if num_codons == 0:
            return

        carrier_set = {p for p in carrier_positions if 0 <= p < num_codons}
        if not carrier_set:
            return

        codon_ids: List[int] = []
        aa_ids: List[int] = []
        site_aas: List[Optional[str]] = []
        for idx, raw_codon in enumerate(codons):
            codon = raw_codon.upper()
            aa = self.codon_table.get(codon, {}).get("amino_acid")
            site_aas.append(aa)
            codon_ids.append(
                MASK_ID if idx in carrier_set else CODON_TO_ID.get(codon, MASK_ID)
            )
            aa_ids.append(
                self.model.aa_to_id.get(aa, self.model.aa_pad_id)
                if aa is not None
                else self.model.aa_pad_id
            )

        max_len = self.model.max_len
        logits_chunks: List[torch.Tensor] = []

        self.model.eval()
        with torch.no_grad():
            # Single pass for genes within max_len; deterministic chunks if longer.
            for start in range(0, num_codons, max_len):
                end = min(num_codons, start + max_len)
                c_t = torch.tensor(
                    [codon_ids[start:end]], dtype=torch.long, device=self.device
                )
                a_t = torch.tensor(
                    [aa_ids[start:end]], dtype=torch.long, device=self.device
                )
                p_t = torch.zeros((1, end - start), dtype=torch.bool, device=self.device)
                chunk_logits = self.model(c_t, a_t, p_t)
                logits_chunks.append(
                    chunk_logits[0].detach().to(device="cpu", dtype=torch.float64)
                )

        logits_cpu = torch.cat(logits_chunks, dim=0)

        for pos in sorted(carrier_set):
            aa = site_aas[pos]
            if aa not in self.base:
                continue
            fam_codons = self._aa_codons[aa]
            fam_ids = self._aa_codon_ids[aa]
            probs = torch.softmax(logits_cpu[pos, fam_ids], dim=-1).tolist()
            self._cache[pos] = quantise_family_probs(fam_codons, probs)

    def family(self, aa: str, prev: Optional[object]) -> Family:
        """Return the quantised synonymous distribution for site *prev* (int index)."""
        if isinstance(prev, int):
            if prev not in self._cache:
                raise KeyError(
                    f"position {prev} not in NeuralFamilyModel cache; "
                    "call predict_gene() first"
                )
            return self._cache[prev]
        return self.base[aa]


def _dist_digest(cache: Dict[int, Family]) -> str:
    payload = [
        [pos, [[c, int(round(p * QUANT_TOTAL))] for c, p in fam]]
        for pos, fam in sorted(cache.items())
    ]
    return hashlib.sha256(json.dumps(payload).encode("utf-8")).hexdigest()


def _self_test() -> None:
    torch.manual_seed(7)
    usage = _load_codon_usage_json()
    codon_table = usage["codon_table"]
    groups = usage["synonymous_groups"]

    # Deterministic synthetic E. coli-like CDS using all 20 amino acids.
    sample_codons = [
        "ATG", "AAA", "CTG", "GAA", "GGC", "ACC", "TAT", "CAG", "CGT", "TTC",
        "GAT", "AAC", "GTG", "CCG", "AGC", "CAT", "ATT", "TGC", "TGG", "GCG",
    ] * 4 + ["TAA"]

    model = MaskedCodonModel(codon_usage=usage)
    nfm = NeuralFamilyModel(model, codon_usage=usage, device="cpu")

    eligible = [
        i for i, c in enumerate(sample_codons)
        if codon_table[c]["amino_acid"] in nfm.base
    ]
    carriers = eligible[::3]

    # Encoder view: original codons at carrier positions.
    nfm.predict_gene(sample_codons, carriers)
    enc_cache = {pos: list(nfm.family(codon_table[sample_codons[pos]]["amino_acid"], pos))
                 for pos in carriers}
    enc_digest = _dist_digest(enc_cache)

    # Decoder view: synonymously mutated codons at every carrier position.
    stamped_codons = list(sample_codons)
    for pos in carriers:
        aa = codon_table[stamped_codons[pos]]["amino_acid"]
        alts = [c for c in groups[aa] if c != stamped_codons[pos]]
        stamped_codons[pos] = alts[0]

    nfm.predict_gene(stamped_codons, carriers)
    dec_cache = {pos: list(nfm.family(codon_table[stamped_codons[pos]]["amino_acid"], pos))
                 for pos in carriers}
    dec_digest = _dist_digest(dec_cache)

    assert enc_cache == dec_cache, "encoder/decoder distributions differ!"
    assert enc_digest == dec_digest, "distribution digest mismatch!"
    for pos, fam in enc_cache.items():
        counts = [p * QUANT_TOTAL for _, p in fam]
        assert all(abs(c - round(c)) == 0.0 and c >= 1 for c in counts), (
            f"non-integer or zero quantised count at pos {pos}: {fam}"
        )
        assert sum(round(c) for c in counts) == QUANT_TOTAL
        assert abs(sum(p for _, p in fam) - 1.0) == 0.0

    print(
        f"  ok nmc self-test: {len(carriers)} carrier sites, "
        f"exact enc/dec match (sha256={enc_digest[:12]}...)"
    )


if __name__ == "__main__":
    _self_test()
