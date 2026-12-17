"""
benchmark_c1_blind.py — Honest key-only (blind) C1 indel-robustness benchmark.

Evaluates the 5 held-out test genes (b3920, b1703, b2022, b0930, b0568) across
30 trials per gene at combined indel rates [0.001, 0.005, 0.01, 0.02] under
three arms:
  1. index_baseline         — HKDF index-permutation scheme, decoded with key + noisy_seq only.
  2. content_anchored_blind — Blind joint frame-drift + anchor HEDGES decoder, key + noisy_seq only.
  3. reference_assisted     — Oracle upper bound (decode_hedges_cds with ref_aas + true carriers).

Saves results to ml/artifacts/c1_blind_benchmark.json and prints a summary table.
"""
import hashlib
import hmac
import json
import sys
import time
from pathlib import Path
from typing import Dict, List, Sequence, Tuple

sys.path.insert(0, str(Path(__file__).parent.parent))
sys.path.insert(0, str(Path(__file__).parent))

from genestamp_ml.bio import load_codon_usage
from genestamp_ml.channel import simulate_channel
from genestamp_ml.embed import embed_bits, find_eligible_positions
from genestamp_ml.extract import extract_bits
from genestamp_ml.sync_hedges import (
    _aa_sequence,
    bits_to_bytes,
    bytes_to_bits,
    decode_hedges_cds,
    decode_hedges_cds_blind,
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
        for idx, s in enumerate(seqs[:5]):
            genes[gids[idx] or f"test_{idx}"] = s
    return genes


def _hkdf_carrier_key(master_key: bytes, seq_len: int) -> bytes:
    salt = b"HelixSign-Carrier-Salt-v1"
    info = f"HelixSign-Carrier-v1|length={seq_len}".encode("utf-8")
    prk = hmac.new(salt, master_key, hashlib.sha256).digest()
    return hmac.new(prk, info + b"\x01", hashlib.sha256).digest()


class _HmacDrbg:
    def __init__(self, seed: bytes) -> None:
        self._seed = seed
        self._counter = 0
        self._block = b""
        self._offset = 0

    def _next_uint32(self) -> int:
        if self._offset + 4 > len(self._block):
            self._block = hmac.new(
                self._seed,
                self._counter.to_bytes(8, "big"),
                hashlib.sha256,
            ).digest()
            self._counter += 1
            self._offset = 0
        val = int.from_bytes(self._block[self._offset : self._offset + 4], "big")
        self._offset += 4
        return val

    def next_int(self, max_exclusive: int) -> int:
        limit = (0x1_0000_0000 // max_exclusive) * max_exclusive
        val = self._next_uint32()
        while val >= limit:
            val = self._next_uint32()
        return val % max_exclusive


def _derive_index_permutation_carriers(
    seq: str,
    codon_usage: dict,
    key: bytes,
) -> List[int]:
    eligible = find_eligible_positions(seq, codon_usage)
    if len(eligible) <= 1:
        return eligible
    prng = _HmacDrbg(_hkdf_carrier_key(key, len(seq)))
    shuffled = list(eligible)
    for i in range(len(shuffled) - 1, 0, -1):
        j = prng.next_int(i + 1)
        shuffled[i], shuffled[j] = shuffled[j], shuffled[i]
    return shuffled


def _encode_index_baseline(
    seq: str,
    cw_bits: Sequence[int],
    codon_usage: dict,
    key: bytes,
) -> str:
    carriers = _derive_index_permutation_carriers(seq, codon_usage, key)
    tiled_bits = [int(cw_bits[i % len(cw_bits)]) & 1 for i in range(len(carriers))]
    stamped, _ = embed_bits(seq, tiled_bits, carriers, codon_usage)
    return stamped


def _decode_index_baseline_blind(
    noisy_seq: str,
    n_bits: int,
    codon_usage: dict,
    key: bytes,
) -> List[int]:
    carriers = _derive_index_permutation_carriers(noisy_seq, codon_usage, key)
    if not carriers:
        return [0] * n_bits
    ests, confs = extract_bits(noisy_seq, carrier_positions=carriers, codon_usage=codon_usage)
    weighted = [0.0] * n_bits
    weights = [0.0] * n_bits
    for idx, (est, conf) in enumerate(zip(ests, confs)):
        m = idx % n_bits
        weighted[m] += est * conf
        weights[m] += conf
    return [
        1 if (weights[m] > 0.0 and weighted[m] / weights[m] >= 0.5) else 0
        for m in range(n_bits)
    ]


def _score_arm(
    cw_bits: Sequence[int],
    rec_bits: Sequence[int],
    payload: bytes,
) -> Tuple[float, bool]:
    correct = sum(1 for a, b in zip(cw_bits, rec_bits) if a == b)
    bit_acc = correct / len(cw_bits)
    ecc_ok = rs_decode_16_8(bits_to_bytes(rec_bits)) == payload
    return bit_acc, ecc_ok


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
    arms = ("index_baseline", "content_anchored_blind", "reference_assisted")
    results: Dict[str, dict] = {}

    encoded_cache: Dict[str, dict] = {}
    for gid, seq in genes.items():
        stamped_hedges, carriers_hedges = encode_hedges_cds(seq, cw_bits, codon_usage, key)
        stamped_index = _encode_index_baseline(seq, cw_bits, codon_usage, key)
        encoded_cache[gid] = {
            "ref_aas": _aa_sequence(seq),
            "stamped_hedges": stamped_hedges,
            "carriers_hedges": carriers_hedges,
            "stamped_index": stamped_index,
        }

    for rate in rates:
        bit_accs: Dict[str, List[float]] = {arm: [] for arm in arms}
        ecc_wins: Dict[str, int] = {arm: 0 for arm in arms}
        total = 0

        for gid, enc in encoded_cache.items():
            stamped_hedges = enc["stamped_hedges"]
            carriers_hedges = enc["carriers_hedges"]
            ref_aas = enc["ref_aas"]
            stamped_index = enc["stamped_index"]

            for _ in range(trials):
                seed = 1000 + total
                noisy_hedges = simulate_channel(
                    stamped_hedges,
                    substitution_rate=0.0,
                    indel_rate=rate,
                    seed=seed,
                )["noisySequence"]
                noisy_index = simulate_channel(
                    stamped_index,
                    substitution_rate=0.0,
                    indel_rate=rate,
                    seed=seed,
                )["noisySequence"]

                rec_idx = _decode_index_baseline_blind(
                    noisy_index, len(cw_bits), codon_usage, key
                )
                acc_idx, ok_idx = _score_arm(cw_bits, rec_idx, payload)
                bit_accs["index_baseline"].append(acc_idx)
                ecc_wins["index_baseline"] += int(ok_idx)

                rec_blind, _ = decode_hedges_cds_blind(
                    noisy_hedges,
                    len(cw_bits),
                    codon_usage,
                    key,
                    beam_width=128,
                )
                acc_blind, ok_blind = _score_arm(cw_bits, rec_blind, payload)
                bit_accs["content_anchored_blind"].append(acc_blind)
                ecc_wins["content_anchored_blind"] += int(ok_blind)

                rec_ref, _ = decode_hedges_cds(
                    noisy_hedges,
                    ref_aas,
                    carriers_hedges,
                    len(cw_bits),
                    codon_usage,
                    key,
                    beam_width=64,
                )
                acc_ref, ok_ref = _score_arm(cw_bits, rec_ref, payload)
                bit_accs["reference_assisted"].append(acc_ref)
                ecc_wins["reference_assisted"] += int(ok_ref)

                total += 1

        rate_key = f"{rate * 100:.1f}%"
        rate_entry: Dict[str, object] = {"indel_rate": rate}
        for arm in arms:
            mean_bit = 100.0 * sum(bit_accs[arm]) / len(bit_accs[arm])
            ecc_rate = 100.0 * ecc_wins[arm] / total
            rate_entry[arm] = {
                "trials": total,
                "mean_bit_recovery_pct": round(mean_bit, 2),
                "post_rs_payload_recovery_pct": round(ecc_rate, 2),
            }
        results[rate_key] = rate_entry

    out = {
        "scheme": "C1_blind_vs_baselines",
        "genes": list(genes.keys()),
        "trials_per_gene": trials,
        "rates": rates,
        "arm_definitions": {
            "index_baseline": (
                "Existing HKDF index-permutation watermarking; decoder receives ONLY "
                "the secret key and noisy sequence (no reference sequence or true carriers)."
            ),
            "content_anchored_blind": (
                "New blind joint frame-drift and content-anchored HEDGES decoder "
                "(decode_hedges_cds_blind); decoder receives ONLY the secret key, "
                "payload length, codon usage table, and noisy sequence."
            ),
            "reference_assisted": (
                "Existing decode_hedges_cds oracle upper bound; decoder receives the "
                "unmutated reference amino-acid sequence (ref_aas) and the encoder's "
                "true carrier indices in addition to the secret key and noisy sequence."
            ),
        },
        "note": (
            "reference_assisted is an oracle upper bound that requires the unmutated "
            "reference amino-acid sequence and true carrier positions; it is NOT a "
            "blind robustness claim. Only index_baseline and content_anchored_blind "
            "reflect key-only verification."
        ),
        "elapsed_sec": round(time.time() - t0, 2),
        "results": results,
    }

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    out_path = ARTIFACTS_DIR / "c1_blind_benchmark.json"
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(out, fh, indent=2)

    print("\nIndel Rate | Arm                    | Trials | Bit Recovery | Post-RS Payload")
    print("-----------+------------------------+--------+--------------+----------------")
    for rate_key, entry in results.items():
        for arm in arms:
            arm_res = entry[arm]
            print(
                f"{rate_key:<10} | {arm:<22} | {arm_res['trials']:6d} | "
                f"{arm_res['mean_bit_recovery_pct']:11.2f}% | "
                f"{arm_res['post_rs_payload_recovery_pct']:14.2f}%"
            )


if __name__ == "__main__":
    main()
