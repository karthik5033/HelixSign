"""
run_phase2_c2.py — Iterations 9–15: C2 Rate-Distortion, Post-ECC under DPE,
Cost-Based Site Selection, and HEDGES Informed-Warden Stealth.
"""
import json
import random
import sys
import time
from pathlib import Path
from typing import Dict, List

sys.path.insert(0, str(Path(__file__).parent.parent))
sys.path.insert(0, str(Path(__file__).parent))

from genestamp_ml.bio import load_codon_usage
from genestamp_ml.channel import simulate_channel
from genestamp_ml.detectors.kmer_detector import KmerXGBoostDetector
from genestamp_ml.dpe import DpeError, embed_dpe, extract_dpe
from genestamp_ml.embed import find_eligible_positions, get_synonymous_map
from genestamp_ml.sync_hedges import (
    bits_to_bytes,
    bytes_to_bits,
    encode_hedges_cds,
    rs_decode_16_8,
    rs_encode_16_8,
)
from train_detector import load_split_sequences

ARTIFACTS_DIR = Path(__file__).parent.parent / "artifacts"
TARGET_IDS = ("b3920", "b1703", "b2022", "b0930", "b0568")


def eval_dpe_post_ecc(
    genes: Dict[str, str],
    usage: dict,
    mode: str,
    slack_bits: int,
    n_carriers: int,
    sub_rate: float,
    trials: int = 20,
) -> Dict[str, float]:
    key = bytes.fromhex("11" * 32)
    payload = bytes([0x9B, 0x40, 0xC3, 0x9F, 0x1D, 0xB2, 0xC9, 0xFD])
    cw_bits = bytes_to_bits(rs_encode_16_8(payload))

    bit_accs: List[float] = []
    ecc_ok = 0
    total = 0
    for gid, seq in genes.items():
        eligible = find_eligible_positions(seq, usage)
        rng = random.Random(42)
        carriers = sorted(rng.sample(eligible, min(n_carriers, len(eligible))))
        try:
            # Repeat cw_bits enough times for embed_dpe capacity
            full_stream = cw_bits * 4
            stamped, used_count, _ = embed_dpe(
                seq, full_stream, carriers, usage, key=key, slack_bits=slack_bits, mode=mode
            )
            used_bits = full_stream[:used_count]
        except (DpeError, ValueError):
            continue
        for _ in range(trials):
            noisy = simulate_channel(stamped, substitution_rate=sub_rate, indel_rate=0.0, seed=5000 + total)["noisySequence"]
            try:
                rec_bits = extract_dpe(noisy, carriers, usage, slack_bits=slack_bits, mode=mode)
            except (DpeError, ValueError):
                rec_bits = []
            m = min(len(used_bits), len(rec_bits))
            if m > 0:
                bit_accs.append(sum(1 for a, b in zip(used_bits[:m], rec_bits[:m]) if a == b) / m)
            if len(rec_bits) >= 128:
                dec = rs_decode_16_8(bits_to_bytes(rec_bits[:128]))
                if dec == payload:
                    ecc_ok += 1
            total += 1
    return {
        "trials": total,
        "mean_bits_embedded": round(len(used_bits), 1) if total else 0.0,
        "bit_recovery_pct": round(100.0 * sum(bit_accs) / len(bit_accs), 2) if bit_accs else 0.0,
        "post_rs_recovery_pct": round(100.0 * ecc_ok / total, 2) if total else 0.0,
    }


def main() -> None:
    t0 = time.time()
    usage = load_codon_usage()
    syn_map = get_synonymous_map(usage)
    test_seqs, test_gids = load_split_sequences("test")
    train_seqs, _ = load_split_sequences("train", max_seqs=1200)
    genes = {gid: s for s, gid in zip(test_seqs, test_gids) if gid in TARGET_IDS}

    results = []

    # Iter 9: Post-ECC RS(16,8) under DPE-context (s=4, M=256) at 1%, 2%, 3% sub
    for rate in (0.01, 0.02, 0.03):
        r = eval_dpe_post_ecc(genes, usage, mode="context", slack_bits=4, n_carriers=256, sub_rate=rate, trials=20)
        results.append({"iteration": f"Iter 9.{int(rate*100)}: DPE-context post-RS(16,8) (s=4, M=256) @ {rate*100:.0f}% sub", "metrics": r})
        print(f"Iter 9 ({rate*100:.0f}% sub): bits={r['mean_bits_embedded']} | bit_rec={r['bit_recovery_pct']}% | post_RS={r['post_rs_recovery_pct']}%")

    # Iter 10: DPE s=4 vs s=6 capacity on b0568 (long gene) and b1703 (short gene)
    for slack in (4, 6):
        r = eval_dpe_post_ecc(genes, usage, mode="context", slack_bits=slack, n_carriers=128, sub_rate=0.01, trials=10)
        results.append({"iteration": f"Iter 10: DPE-context capacity/recovery (s={slack}, M=128) @ 1% sub", "metrics": r})
        print(f"Iter 10 (s={slack}, M=128): bit_rec={r['bit_recovery_pct']}% | post_RS={r['post_rs_recovery_pct']}%")

    # Iter 11 & 14: Cost-based site selection (prefer 4/6-fold degenerate codons) vs random M=64 on k-mer AUC
    def stamp_dpe_subset(seqs: List[str], seed: int, cost_based: bool) -> List[str]:
        rng = random.Random(seed)
        out = []
        for s in seqs:
            eligible = find_eligible_positions(s, usage)
            if len(eligible) < 64:
                out.append(s)
                continue
            if cost_based:
                # Prefer 4- and 6-fold degenerate sites (lowest per-site entropy distortion)
                high_deg = [p for p in eligible if len(syn_map.get(_codon_aa(s, p, usage), [])) >= 4]
                low_deg = [p for p in eligible if p not in set(high_deg)]
                rng.shuffle(high_deg)
                rng.shuffle(low_deg)
                carriers = sorted((high_deg + low_deg)[:64])
            else:
                carriers = sorted(rng.sample(eligible, 64))
            bits = [rng.randint(0, 1) for _ in range(512)]
            key = bytes(rng.randrange(256) for _ in range(16))
            try:
                st, _, _ = embed_dpe(s, bits, carriers, usage, key=key, slack_bits=6, mode="context")
                out.append(st)
            except DpeError:
                out.append(s)
        return out

    def _codon_aa(s: str, pos: int, u: dict) -> str:
        c = s[pos * 3 : pos * 3 + 3].upper()
        return u.get("codon_table", {}).get(c, {}).get("amino_acid", "")

    for label, cost_flag in [("Iter 11: Random M=64 DPE-context k-mer AUC", False), ("Iter 14: Cost-selected (4/6-fold) M=64 DPE-context k-mer AUC", True)]:
        tr_wm = stamp_dpe_subset(train_seqs, seed=42, cost_based=cost_flag)
        te_wm = stamp_dpe_subset(test_seqs, seed=542, cost_based=cost_flag)
        det = KmerXGBoostDetector()
        det.fit(train_seqs, tr_wm)
        ev = det.evaluate(test_seqs, te_wm)
        results.append({"iteration": label, "metrics": {"kmer_auc": round(ev["auc"], 4), "accuracy": round(ev["accuracy"], 4)}})
        print(f"{label} -> AUC={ev['auc']:.4f}, acc={ev['accuracy']:.4f}")

    # Iter 15: HEDGES (C1) informed k-mer AUC (does keystream randomization hide rank-2's 0/1 bias?)
    def stamp_hedges(seqs: List[str], seed: int) -> List[str]:
        rng = random.Random(seed)
        out = []
        for s in seqs:
            eligible = find_eligible_positions(s, usage)
            if len(eligible) < 128:
                out.append(s)
                continue
            bits = [rng.randint(0, 1) for _ in range(128)]
            key = bytes(rng.randrange(256) for _ in range(16))
            try:
                st, _ = encode_hedges_cds(s, bits, usage, key)
                out.append(st)
            except ValueError:
                out.append(s)
        return out

    tr_h = stamp_hedges(train_seqs, seed=42)
    te_h = stamp_hedges(test_seqs, seed=542)
    det_h = KmerXGBoostDetector()
    det_h.fit(train_seqs, tr_h)
    ev_h = det_h.evaluate(test_seqs, te_h)
    results.append({"iteration": "Iter 15: C1 HEDGES informed k-mer AUC (full-gene)", "metrics": {"kmer_auc": round(ev_h["auc"], 4), "accuracy": round(ev_h["accuracy"], 4)}})
    print(f"Iter 15 (HEDGES full-gene k-mer AUC) -> AUC={ev_h['auc']:.4f}, acc={ev_h['accuracy']:.4f}")

    log_path = ARTIFACTS_DIR / "experiment_log.json"
    existing = json.loads(log_path.read_text()) if log_path.exists() else {}
    existing["phase2_c2"] = results
    existing["phase2_elapsed_sec"] = round(time.time() - t0, 2)
    log_path.write_text(json.dumps(existing, indent=2))


if __name__ == "__main__":
    main()
