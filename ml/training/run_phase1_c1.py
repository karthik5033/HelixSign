"""
run_phase1_c1.py — Iterations 1–8: C1 HEDGES + Erasure-Aware RS(16,8) Experiments.
"""
import json
import sys
import time
from pathlib import Path
from typing import Dict, List

sys.path.insert(0, str(Path(__file__).parent.parent))
sys.path.insert(0, str(Path(__file__).parent))

from genestamp_ml.bio import load_codon_usage
from genestamp_ml.channel import simulate_channel
from genestamp_ml.sync_hedges import (
    _aa_sequence,
    bits_to_bytes,
    bytes_to_bits,
    decode_hedges_cds,
    encode_hedges_cds,
    rs_decode_16_8,
    rs_decode_with_confidence_erasures,
    rs_encode_16_8,
    select_content_anchored_carriers,
)
from train_detector import load_split_sequences

ARTIFACTS_DIR = Path(__file__).parent.parent / "artifacts"
TARGET_IDS = ("b3920", "b1703", "b2022", "b0930", "b0568")


def load_five_genes() -> Dict[str, str]:
    seqs, gids = load_split_sequences("test")
    genes = {gid: s for s, gid in zip(seqs, gids) if gid in TARGET_IDS}
    if not genes:
        genes = {gids[i] or f"test_{i}": s for i, s in enumerate(seqs[:5])}
    return genes


def eval_c1(
    genes: Dict[str, str],
    codon_usage: dict,
    key: bytes,
    payload: bytes,
    cw_bits: List[int],
    sub_rate: float,
    indel_rate: float,
    beam_width: int = 64,
    indel_penalty: float = 1.6,
    sub_cost: float = 1.15,
    use_erasures: bool = False,
    trials: int = 30,
) -> Dict[str, float]:
    bit_accs: List[float] = []
    ecc_ok = 0
    total = 0
    for gid, seq in genes.items():
        stamped, carriers = encode_hedges_cds(seq, cw_bits, codon_usage, key)
        ref_aas = _aa_sequence(seq)
        for _ in range(trials):
            noisy = simulate_channel(
                stamped,
                substitution_rate=sub_rate,
                indel_rate=indel_rate,
                seed=2000 + total,
            )["noisySequence"]
            rec_bits, confs = decode_hedges_cds(
                noisy,
                ref_aas,
                carriers,
                len(cw_bits),
                codon_usage,
                key,
                beam_width=beam_width,
                indel_penalty=indel_penalty,
                sub_cost=sub_cost,
            )
            bit_accs.append(sum(1 for a, b in zip(cw_bits, rec_bits) if a == b) / len(cw_bits))
            if use_erasures:
                dec = rs_decode_with_confidence_erasures(rec_bits, confs, max_erasure_bytes=6)
            else:
                dec = rs_decode_16_8(bits_to_bytes(rec_bits))
            if dec == payload:
                ecc_ok += 1
            total += 1
    return {
        "trials": total,
        "bit_recovery_pct": round(100.0 * sum(bit_accs) / len(bit_accs), 2),
        "post_rs_recovery_pct": round(100.0 * ecc_ok / total, 2),
        "ecc_success": ecc_ok,
    }


def main() -> None:
    t0 = time.time()
    usage = load_codon_usage()
    genes = load_five_genes()
    key = bytes.fromhex("11" * 32)
    payload = bytes([0x9B, 0x40, 0xC3, 0x9F, 0x1D, 0xB2, 0xC9, 0xFD])
    cw_bits = bytes_to_bits(rs_encode_16_8(payload))

    experiments = []

    configs = [
        ("Iter 1: Baseline HEDGES (beam=64, indel=1.6, hard RS) @ 0.5% indel", dict(sub_rate=0.0, indel_rate=0.005, beam_width=64, indel_penalty=1.6, sub_cost=1.15, use_erasures=False)),
        ("Iter 2: Erasure-aware RS(16,8) (beam=64, indel=1.6) @ 0.5% indel", dict(sub_rate=0.0, indel_rate=0.005, beam_width=64, indel_penalty=1.6, sub_cost=1.15, use_erasures=True)),
        ("Iter 3: Tuned beam=128, indel=1.35, sub=1.05 + erasure RS @ 0.5% indel", dict(sub_rate=0.0, indel_rate=0.005, beam_width=128, indel_penalty=1.35, sub_cost=1.05, use_erasures=True)),
        ("Iter 4: Tuned beam=128, indel=1.15, sub=1.00 + erasure RS @ 0.5% indel", dict(sub_rate=0.0, indel_rate=0.005, beam_width=128, indel_penalty=1.15, sub_cost=1.00, use_erasures=True)),
        ("Iter 5: Best C1 @ 0.1% indel", dict(sub_rate=0.0, indel_rate=0.001, beam_width=128, indel_penalty=1.35, sub_cost=1.05, use_erasures=True)),
        ("Iter 6: Best C1 @ 1.0% sub + 0.5% indel (combined channel)", dict(sub_rate=0.01, indel_rate=0.005, beam_width=128, indel_penalty=1.35, sub_cost=1.05, use_erasures=True)),
        ("Iter 7: Best C1 @ 2.0% sub + 0.5% indel (heavy combined channel)", dict(sub_rate=0.02, indel_rate=0.005, beam_width=128, indel_penalty=1.35, sub_cost=1.05, use_erasures=True)),
    ]

    for label, kw in configs:
        res = eval_c1(genes, usage, key, payload, cw_bits, **kw)
        experiments.append({"iteration": label, "params": kw, "metrics": res})
        print(f"{label} -> bit={res['bit_recovery_pct']}% | post_RS={res['post_rs_recovery_pct']}% ({res['ecc_success']}/{res['trials']})")

    # Iter 8: Content-anchored carrier stability under 1% synonymous swaps + 0.5% indel
    jaccard_scores: List[float] = []
    for gid, seq in genes.items():
        c_orig = set(select_content_anchored_carriers(seq, usage, key, n_carriers=64))
        # Apply 10 synonymous swaps to non-anchored or random codons (protein invariant)
        noisy_sub = simulate_channel(seq, substitution_rate=0.01, indel_rate=0.0, seed=42)["noisySequence"]
        c_noisy = set(select_content_anchored_carriers(noisy_sub, usage, key, n_carriers=64))
        jaccard_scores.append(len(c_orig & c_noisy) / len(c_orig | c_noisy))
    iter8 = {
        "iteration": "Iter 8: Content-anchored 5-AA carrier Jaccard under 1% random base noise",
        "params": {"n_carriers": 64, "sub_rate": 0.01},
        "metrics": {"mean_jaccard": round(sum(jaccard_scores) / len(jaccard_scores), 4)},
    }
    experiments.append(iter8)
    print(f"{iter8['iteration']} -> mean_jaccard={iter8['metrics']['mean_jaccard']}")

    log_path = ARTIFACTS_DIR / "experiment_log.json"
    with open(log_path, "w") as fh:
        json.dump({"phase1_c1": experiments, "elapsed_sec": round(time.time() - t0, 2)}, fh, indent=2)


if __name__ == "__main__":
    main()
