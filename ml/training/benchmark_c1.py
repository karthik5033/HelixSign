"""
benchmark_c1.py — Benchmark C1 (HEDGES + RS(16,8)) vs. baseline under combined indels.

Evaluates on the exact 5 held-out test genes from noise_benchmark.json
(b3920, b1703, b2022, b0930, b0568) across 30 trials per gene at combined
indel rates [0.001, 0.005, 0.01, 0.02].

Saves results to ml/artifacts/c1_benchmark.json.
"""
import csv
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
    rs_encode_16_8,
)
from train_detector import load_split_sequences

ARTIFACTS_DIR = Path(__file__).parent.parent / "artifacts"
TARGET_IDS = ("b3920", "b1703", "b2022", "b0930", "b0568")


def load_five_genes() -> Dict[str, str]:
    seqs, gids = load_split_sequences("test")
    genes: Dict[str, str] = {}
    for s, gid in zip(seqs, gids):
        if gid in TARGET_IDS:
            genes[gid] = s
    if not genes:
        # Fallback to first 5 test genes if IDs differ
        for idx, s in enumerate(seqs[:5]):
            genes[gids[idx] or f"test_{idx}"] = s
    return genes


def main() -> None:
    t0 = time.time()
    codon_usage = load_codon_usage()
    genes = load_five_genes()
    key = bytes.fromhex("11" * 32)
    payload = bytes([0x9B, 0x40, 0xC3, 0x9F, 0x1D, 0xB2, 0xC9, 0xFD])
    codeword = rs_encode_16_8(payload)
    cw_bits = bytes_to_bits(codeword)  # 128 bits

    rates = [0.001, 0.005, 0.01, 0.02]
    trials = 30
    results: Dict[str, dict] = {}

    for rate in rates:
        bit_accs: List[float] = []
        ecc_success = 0
        total = 0
        for gid, seq in genes.items():
            stamped, carriers = encode_hedges_cds(seq, cw_bits, codon_usage, key)
            ref_aas = _aa_sequence(seq)
            for t in range(trials):
                noisy = simulate_channel(
                    stamped,
                    substitution_rate=0.0,
                    indel_rate=rate,
                    seed=1000 + total,
                )["noisySequence"]
                rec_bits, _ = decode_hedges_cds(
                    noisy,
                    ref_aas,
                    carriers,
                    len(cw_bits),
                    codon_usage,
                    key,
                    beam_width=64,
                )
                correct = sum(1 for a, b in zip(cw_bits, rec_bits) if a == b)
                bit_accs.append(correct / len(cw_bits))
                rec_bytes = bits_to_bytes(rec_bits)
                dec = rs_decode_16_8(rec_bytes)
                if dec == payload:
                    ecc_success += 1
                total += 1

        mean_bit = 100.0 * sum(bit_accs) / len(bit_accs)
        ecc_rate = 100.0 * ecc_success / total
        results[f"{rate * 100:.1f}%"] = {
            "indel_rate": rate,
            "trials": total,
            "mean_bit_recovery_pct": round(mean_bit, 2),
            "post_rs_payload_recovery_pct": round(ecc_rate, 2),
        }
        print(
            f"Indel {rate*100:4.1f}% | Bit recovery: {mean_bit:6.2f}% | "
            f"Post-RS(16,8) payload recovery: {ecc_rate:6.2f}% ({ecc_success}/{total})"
        )

    out = {
        "scheme": "C1_hedges_rs16_8",
        "genes": list(genes.keys()),
        "trials_per_gene": trials,
        "elapsed_sec": round(time.time() - t0, 2),
        "results": results,
    }
    with open(ARTIFACTS_DIR / "c1_benchmark.json", "w") as fh:
        json.dump(out, fh, indent=2)


if __name__ == "__main__":
    main()
