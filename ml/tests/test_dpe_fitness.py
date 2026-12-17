"""Unit tests for C3+C4 DPE fitness guards, spaced carriers, and bio motif proxies."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from genestamp_ml.bio import (
    assert_protein_identity,
    count_forbidden_motifs,
    load_codon_usage,
    mrna_5prime_metrics,
)
from genestamp_ml.dpe import embed_dpe, extract_dpe, select_spaced_carriers
from genestamp_ml.embed import find_eligible_positions
from genestamp_ml.sync_hedges import decode_hedges_cds, encode_dp_hedges_cds


def _sample_cds(n_codons: int = 120) -> str:
    # Repeating diverse CDS with many 4/6-fold degenerate amino acids
    unit = "ATGCTGAAAGGCACCGTTTCCTCTGAACGTCCGGAT"  # 12 codons
    return (unit * (n_codons // 12)) + "TAA"


def test_select_spaced_carriers_enforces_min_gap():
    elig = list(range(10, 100))
    chosen = select_spaced_carriers(elig, b"key-123", max_carriers=25, min_gap=3)
    assert len(chosen) == 25
    assert all(chosen[i + 1] - chosen[i] >= 3 for i in range(len(chosen) - 1))


def test_embed_dpe_ramp_protection_and_roundtrip():
    usage = load_codon_usage()
    seq = _sample_cds(120)
    elig = find_eligible_positions(seq, usage)
    bits = [1, 0, 1, 1, 0, 0, 1, 0] * 16
    stamped, used, muts = embed_dpe(
        seq,
        bits,
        elig[:50],
        usage,
        key=b"secret-key",
        mode="global",
        min_codon_pos=15,
        max_homopolymer_retry=4,
        avoid_forbidden_motifs=True,
    )
    assert_protein_identity(seq, stamped)
    # First 45 nt (codons 0..14) must be untouched
    assert stamped[:45] == seq[:45]
    assert all(m["codonIndex"] >= 15 for m in muts)
    used_pos = [p for p in elig[:50] if p >= 15]
    recovered = extract_dpe(stamped, used_pos, usage, mode="global")
    assert recovered == bits[:used]


def test_forbidden_motifs_and_5prime_metrics():
    seq = "ATGGAATTCAGGAGGGGGGG" + "CTG" * 20
    motifs = count_forbidden_motifs(seq)
    assert motifs["counts"]["GAATTC"] == 1
    assert motifs["counts"]["AGGAGG"] == 1
    assert motifs["total"] >= 2
    m5 = mrna_5prime_metrics(seq)
    assert 0.0 <= m5["gc5Prime"] <= 100.0
    assert m5["hairpinScore5Prime"] >= 0


def test_dp_hedges_roundtrip_with_3bp_deletion():
    usage = load_codon_usage()
    seq = _sample_cds(144)
    from genestamp_ml.bio import translate_seq

    bits = [1, 0, 1, 0, 1, 1, 0, 0] * 4  # 32 bits
    key = b"dp-hedges-test-key"
    stamped, carriers = encode_dp_hedges_cds(
        seq, bits, usage, key, max_carriers=64, min_gap=2, min_codon_pos=15
    )
    assert_protein_identity(seq, stamped)
    assert stamped[:45] == seq[:45]
    # Inject a 3-bp codon deletion near the middle
    noisy = stamped[:180] + stamped[183:]
    dec_bits, _ = decode_hedges_cds(
        noisy, list(translate_seq(seq)), carriers, len(bits), usage, key,
        beam_width=64, indel_penalty=1.35, sub_cost=1.05, dp_mode=True,
    )
    acc = sum(1 for a, b in zip(dec_bits, bits) if a == b) / len(bits)
    assert acc >= 0.80
