"""Tests for blind (key-only) HEDGES decoding and content-anchored carrier re-locking."""
import inspect
import sys
from pathlib import Path
from typing import Dict

sys.path.insert(0, str(Path(__file__).parent.parent))
sys.path.insert(0, str(Path(__file__).parent))

from genestamp_ml.bio import load_codon_usage
from genestamp_ml.sync_hedges import (
    bits_to_bytes,
    bytes_to_bits,
    decode_hedges_cds_blind,
    derive_carriers_blind,
    encode_hedges_cds,
    rs_decode_16_8,
    rs_encode_16_8,
)
from test_sync_hedges import _sample_cds

_TEST_GENES_FASTA = Path(__file__).resolve().parent.parent / "data" / "test_genes.fasta"


def _load_test_genes() -> Dict[str, str]:
    genes: Dict[str, str] = {"sample_cds": _sample_cds()}
    if _TEST_GENES_FASTA.exists():
        cur_id = None
        buf = []
        for line in _TEST_GENES_FASTA.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line:
                continue
            if line.startswith(">"):
                if cur_id is not None and buf:
                    genes[cur_id] = "".join(buf)
                cur_id = line[1:].split()[0]
                buf = []
            else:
                buf.append(line.upper())
        if cur_id is not None and buf:
            genes[cur_id] = "".join(buf)
    return genes


def test_blind_decoder_signature_has_no_reference():
    sig = inspect.signature(decode_hedges_cds_blind)
    forbidden = {"ref_aas", "carriers", "original", "reference", "mutations"}
    overlap = set(sig.parameters.keys()) & forbidden
    assert not overlap, f"Blind decoder must not accept reference args: {overlap}"


def test_blind_roundtrip_clean():
    usage = load_codon_usage()
    genes = _load_test_genes()
    key = bytes.fromhex("11" * 32)
    payload = bytes([0x9B, 0x40, 0xC3, 0x9F, 0x1D, 0xB2, 0xC9, 0xFD])
    cw_bits = bytes_to_bits(rs_encode_16_8(payload))

    tested = 0
    for gid, seq in list(genes.items())[:3]:
        stamped, _ = encode_hedges_cds(seq, cw_bits, usage, key)
        rec_bits, confs = decode_hedges_cds_blind(stamped, len(cw_bits), usage, key)
        assert rec_bits == cw_bits, f"Bit mismatch on clean gene {gid}"
        assert len(confs) == len(cw_bits)
        assert rs_decode_16_8(bits_to_bytes(rec_bits)) == payload
        tested += 1
    assert tested >= 2


def test_blind_carriers_match_truth_on_clean_sequence():
    usage = load_codon_usage()
    genes = _load_test_genes()
    key = bytes.fromhex("11" * 32)
    payload = bytes([0x12, 0x34, 0x56, 0x78, 0x9A, 0xBC, 0xDE, 0xF0])
    cw_bits = bytes_to_bits(rs_encode_16_8(payload))

    seq_sample = genes["sample_cds"]
    stamped, carriers = encode_hedges_cds(seq_sample, cw_bits, usage, key)
    derived = derive_carriers_blind(stamped, usage, key)
    assert derived == carriers

    target_seq = genes.get("b1703", seq_sample)
    stamped_sub, carriers_sub = encode_hedges_cds(
        target_seq, cw_bits, usage, key, max_carriers=128
    )
    derived_sub = derive_carriers_blind(stamped_sub, usage, key, max_carriers=128)
    assert derived_sub == carriers_sub


def test_blind_carriers_relock_under_correct_drift():
    usage = load_codon_usage()
    genes = _load_test_genes()
    key = bytes.fromhex("11" * 32)
    payload = bytes([0x9B, 0x40, 0xC3, 0x9F, 0x1D, 0xB2, 0xC9, 0xFD])
    cw_bits = bytes_to_bits(rs_encode_16_8(payload))

    seq = genes.get("b1703", genes["sample_cds"])
    stamped, carriers = encode_hedges_cds(seq, cw_bits, usage, key, max_carriers=128)

    # Single-base deletion near the 5' end (nucleotide index 31, inside codon 10)
    del_nt = 31
    mutated = stamped[:del_nt] + stamped[del_nt + 1 :]
    downstream_start = del_nt // 3 + 3  # skip damaged codon + 2-codon 5-AA window radius

    derived = derive_carriers_blind(mutated, usage, key, max_carriers=128, drift=-1)

    true_downstream = {c for c in carriers if c >= downstream_start}
    derived_downstream = {c for c in derived if c >= downstream_start}
    jaccard = len(true_downstream & derived_downstream) / len(true_downstream | derived_downstream)
    assert jaccard > 0.8, f"Expected downstream Jaccard > 0.8 under drift=-1, got {jaccard:.3f}"


def test_blind_decoder_recovers_carriers_after_indel():
    usage = load_codon_usage()
    genes = _load_test_genes()
    key = bytes.fromhex("11" * 32)
    payload = bytes([0x9B, 0x40, 0xC3, 0x9F, 0x1D, 0xB2, 0xC9, 0xFD])
    cw_bits = bytes_to_bits(rs_encode_16_8(payload))

    seq = genes.get("b1703", genes["sample_cds"])

    stamped_full, carriers_full = encode_hedges_cds(seq, cw_bits, usage, key)
    mutated_full = stamped_full[:31] + stamped_full[32:]
    rec_bits, confs, meta_full = decode_hedges_cds_blind(
        mutated_full, len(cw_bits), usage, key, return_metadata=True
    )
    assert len(confs) == len(cw_bits)
    assert rs_decode_16_8(bits_to_bytes(rec_bits)) == payload
    best_full = set(meta_full["carriers"])
    true_full = set(carriers_full)
    jaccard_full = len(true_full & best_full) / len(true_full | best_full)
    assert jaccard_full > 0.6, f"Expected Jaccard > 0.6 after 1-bp deletion, got {jaccard_full:.3f}"

    stamped_sub, carriers_sub = encode_hedges_cds(seq, cw_bits, usage, key, max_carriers=128)
    mutated_sub = stamped_sub[:31] + stamped_sub[32:]
    _, _, meta_sub = decode_hedges_cds_blind(
        mutated_sub, len(cw_bits), usage, key, max_carriers=128, return_metadata=True
    )
    best_sub = set(meta_sub["carriers"])
    true_sub = set(carriers_sub)
    jaccard_sub = len(true_sub & best_sub) / len(true_sub | best_sub)
    assert jaccard_sub > 0.6, (
        f"Expected subset Jaccard > 0.6 after 1-bp deletion, got {jaccard_sub:.3f}"
    )
