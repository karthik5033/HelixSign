"""Tests for C1 content-anchored carrier selection and HEDGES indel-robust coding."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from genestamp_ml.bio import assert_protein_identity, load_codon_usage
from genestamp_ml.channel import simulate_channel
from genestamp_ml.sync_hedges import (
    _aa_sequence,
    bits_to_bytes,
    bytes_to_bits,
    decode_hedges_cds,
    encode_hedges_cds,
    rs_decode_16_8,
    rs_encode_16_8,
    select_content_anchored_carriers,
)


def _sample_cds() -> str:
    # 150 codons (450 nt) of valid bacterial CDS
    block = "ATGTTTCTGATCGTGAGCCCGACCGCGTACCATCAGAACAAAGATGAATGCCGTGGT"
    return (block * 8)[:447] + "TAA"


def test_rs_16_8_roundtrip_and_4_errors():
    payload = bytes([0x9B, 0x40, 0xC3, 0x9F, 0x1D, 0xB2, 0xC9, 0xFD])
    cw = bytearray(rs_encode_16_8(payload))
    assert len(cw) == 16
    assert rs_decode_16_8(bytes(cw)) == payload

    # Corrupt 4 bytes
    for idx in (0, 3, 9, 14):
        cw[idx] ^= 0x5A
    assert rs_decode_16_8(bytes(cw)) == payload


def test_content_anchored_carriers_invariant_to_synonymous_swaps():
    usage = load_codon_usage()
    seq = _sample_cds()
    key = bytes.fromhex("11" * 32)
    c1 = select_content_anchored_carriers(seq, usage, key, n_carriers=64)
    # Swap TTT -> TTC at codon 1 (synonymous Phe)
    swapped = seq[:3] + "TTC" + seq[6:]
    c2 = select_content_anchored_carriers(swapped, usage, key, n_carriers=64)
    assert c1 == c2
    assert len(c1) == 64


def test_hedges_clean_and_indel_recovery():
    usage = load_codon_usage()
    seq = _sample_cds()
    key = bytes.fromhex("11" * 32)
    payload = bytes([0x12, 0x34, 0x56, 0x78, 0x9A, 0xBC, 0xDE, 0xF0])
    cw_bits = bytes_to_bits(rs_encode_16_8(payload))

    stamped, carriers = encode_hedges_cds(seq, cw_bits, usage, key)
    assert assert_protein_identity(seq, stamped)

    ref_aas = _aa_sequence(seq)
    rec_clean, _ = decode_hedges_cds(stamped, ref_aas, carriers, len(cw_bits), usage, key)
    assert rs_decode_16_8(bits_to_bytes(rec_clean)) == payload

    noisy = simulate_channel(stamped, substitution_rate=0.0, indel_rate=0.005, seed=7)["noisySequence"]
    rec_noisy, _ = decode_hedges_cds(noisy, ref_aas, carriers, len(cw_bits), usage, key)
    correct = sum(1 for a, b in zip(cw_bits, rec_noisy) if a == b)
    assert correct / len(cw_bits) >= 0.85
