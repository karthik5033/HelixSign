"""
test_nmc.py — Tests for Neural Masked Codon (NMC) host model and DPE mode="neural".
"""
import random
import sys
from pathlib import Path
from typing import List

import pytest
import torch

ML_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ML_DIR))

from genestamp_ml.bio import assert_protein_identity, load_codon_usage
from genestamp_ml.dpe import embed_dpe, extract_dpe
from genestamp_ml.embed import find_eligible_positions
from genestamp_ml.nmc import MaskedCodonModel, NeuralFamilyModel, QUANT_TOTAL

TEST_FASTA = ML_DIR / "data" / "test_genes.fasta"


def _load_fasta(path: Path) -> List[str]:
    seqs: List[str] = []
    cur: List[str] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith(">"):
            if cur:
                seqs.append("".join(cur))
            cur = []
        else:
            cur.append(line.strip().upper())
    if cur:
        seqs.append("".join(cur))
    return seqs


@pytest.fixture(scope="module")
def codon_usage() -> dict:
    return load_codon_usage()


@pytest.fixture(scope="module")
def test_genes() -> List[str]:
    seqs = [
        s for s in _load_fasta(TEST_FASTA)
        if len(s) >= 300 and len(s) % 3 == 0 and set(s) <= set("ACGT")
    ]
    assert seqs, f"no usable test sequences in {TEST_FASTA}"
    return seqs


@pytest.fixture(scope="module")
def small_neural_model(codon_usage: dict) -> NeuralFamilyModel:
    torch.manual_seed(17)
    model = MaskedCodonModel(
        d_model=48,
        n_layers=2,
        n_heads=4,
        dropout=0.0,
        max_len=1024,
        dim_feedforward=96,
        codon_usage=codon_usage,
    )
    return NeuralFamilyModel(model, codon_usage=codon_usage, device="cpu")


def test_dpe_neural_roundtrip_on_test_genes(
    codon_usage: dict,
    test_genes: List[str],
    small_neural_model: NeuralFamilyModel,
) -> None:
    rng = random.Random(42)
    tested = 0
    for seq in test_genes[:3]:
        eligible = find_eligible_positions(seq, codon_usage)
        if len(eligible) < 32:
            continue
        carriers = sorted(rng.sample(eligible, min(48, len(eligible))))
        payload = [rng.randint(0, 1) for _ in range(512)]
        key = bytes(rng.randrange(256) for _ in range(16))

        stamped, used, _muts = embed_dpe(
            seq,
            payload,
            carriers,
            codon_usage,
            key=key,
            mode="neural",
            nmc_model=small_neural_model,
        )
        recovered = extract_dpe(
            stamped,
            carriers,
            codon_usage,
            mode="neural",
            nmc_model=small_neural_model,
        )

        assert used > 0
        assert recovered == payload[:used]
        assert len(stamped) == len(seq)
        assert_protein_identity(seq, stamped)
        tested += 1

    assert tested >= 2


def test_dpe_neural_checkpoint_roundtrip(
    tmp_path: Path,
    codon_usage: dict,
    test_genes: List[str],
) -> None:
    torch.manual_seed(99)
    model = MaskedCodonModel(
        d_model=48,
        n_layers=2,
        n_heads=4,
        dropout=0.1,
        max_len=1024,
        dim_feedforward=96,
        codon_usage=codon_usage,
    )
    ckpt_path = tmp_path / "nmc.pt"
    torch.save(
        {
            "model_state_dict": model.state_dict(),
            "config": model.config_dict(),
        },
        ckpt_path,
    )

    seq = test_genes[0]
    rng = random.Random(123)
    eligible = find_eligible_positions(seq, codon_usage)
    carriers = sorted(rng.sample(eligible, min(40, len(eligible))))
    payload = [rng.randint(0, 1) for _ in range(256)]
    key = b"checkpoint-test!"

    stamped, used, _ = embed_dpe(
        seq,
        payload,
        carriers,
        codon_usage,
        key=key,
        mode="neural",
        nmc_model=ckpt_path,
    )
    recovered = extract_dpe(
        stamped,
        carriers,
        codon_usage,
        mode="neural",
        nmc_model=ckpt_path,
    )

    assert used > 0
    assert recovered == payload[:used]
    assert_protein_identity(seq, stamped)


def test_nmc_quantisation_and_chunked_gene_roundtrip(
    codon_usage: dict,
    test_genes: List[str],
) -> None:
    torch.manual_seed(5)
    # Use max_len=128 so genes >128 codons exercise deterministic chunking.
    small_chunk_model = MaskedCodonModel(
        d_model=32,
        n_layers=2,
        n_heads=4,
        dropout=0.0,
        max_len=128,
        dim_feedforward=64,
        codon_usage=codon_usage,
    )
    nfm = NeuralFamilyModel(small_chunk_model, codon_usage=codon_usage, device="cpu")

    seq = max(test_genes, key=len)
    codons = [seq[i:i + 3] for i in range(0, len(seq), 3)]
    assert len(codons) > 128

    rng = random.Random(7)
    eligible = find_eligible_positions(seq, codon_usage)
    carriers = sorted(rng.sample(eligible, min(48, len(eligible))))

    nfm.predict_gene(codons, carriers)
    codon_table = codon_usage["codon_table"]
    for pos in carriers:
        aa = codon_table[codons[pos]]["amino_acid"]
        fam = nfm.family(aa, pos)
        counts = [p * QUANT_TOTAL for _, p in fam]
        assert all(c >= 1 and c == int(c) for c in counts)
        assert sum(int(c) for c in counts) == QUANT_TOTAL

    payload = [rng.randint(0, 1) for _ in range(512)]
    stamped, used, _ = embed_dpe(
        seq,
        payload,
        carriers,
        codon_usage,
        key=b"chunk-test",
        mode="neural",
        nmc_model=nfm,
    )
    recovered = extract_dpe(
        stamped,
        carriers,
        codon_usage,
        mode="neural",
        nmc_model=nfm,
    )
    assert used > 0
    assert recovered == payload[:used]
    assert_protein_identity(seq, stamped)


def test_existing_dpe_modes_unchanged(
    codon_usage: dict,
    test_genes: List[str],
) -> None:
    seq = test_genes[0]
    rng = random.Random(11)
    eligible = find_eligible_positions(seq, codon_usage)
    carriers = sorted(rng.sample(eligible, min(40, len(eligible))))
    payload = [rng.randint(0, 1) for _ in range(256)]

    for mode in ("global", "gene"):
        stamped, used, _ = embed_dpe(
            seq, payload, carriers, codon_usage, key=b"k", mode=mode
        )
        recovered = extract_dpe(stamped, carriers, codon_usage, mode=mode)
        assert used > 0
        assert recovered == payload[:used]
        assert_protein_identity(seq, stamped)
