"""Sweep sparse_k and repetition to measure capacity/distortion/robustness tradeoff."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any, Dict, List

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from ml.fingerprint.attacks import (
    attack_fp16,
    attack_gaussian_noise,
    attack_int8,
    attack_prune,
)
from ml.fingerprint.fingerprint import (
    DEFAULT_MARGIN,
    PAYLOAD_BITS,
    embed_weights,
    extract_weights,
)
from ml.fingerprint.safetensors_io import load_safetensors
from ml.fingerprint.train_tiny import OUT_DIR, evaluate_accuracy, load_digits_split, train_baseline

DEMO_OWNER = "Acme Bio"
DEMO_SECRET = "helixsign-model-demo-key"

K_VALUES = [64, 128, 256, 512, 1024]
REP_VALUES = [1, 3, 5]


def run_sweep() -> Dict[str, Any]:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    baseline_path = OUT_DIR / "baseline.safetensors"
    if not baseline_path.exists():
        train_baseline(seed=42, out_dir=OUT_DIR)

    base_weights, _ = load_safetensors(baseline_path)
    _, _, X_test, y_test = load_digits_split(seed=42)
    acc_before = evaluate_accuracy(X_test, y_test, base_weights)

    rows: List[Dict[str, Any]] = []
    for rep in REP_VALUES:
        for k in K_VALUES:
            emb_lstsq = embed_weights(
                base_weights,
                owner=DEMO_OWNER,
                secret=DEMO_SECRET,
                margin=DEFAULT_MARGIN,
                sparse_k=k,
                repetition=rep,
                solver="lstsq",
            )
            emb_greedy = embed_weights(
                base_weights,
                owner=DEMO_OWNER,
                secret=DEMO_SECRET,
                margin=DEFAULT_MARGIN,
                sparse_k=k,
                repetition=rep,
                solver="greedy",
            )
            fp_w = emb_lstsq.weights
            acc_after = evaluate_accuracy(X_test, y_test, fp_w)
            acc_drop_pp = (acc_before - acc_after) * 100.0
            projections = PAYLOAD_BITS * rep
            overlap = (projections * min(k, emb_lstsq.weight_count)) / emb_lstsq.weight_count

            att_fp16 = extract_weights(
                attack_fp16(fp_w), secret=DEMO_SECRET, expected_owner=DEMO_OWNER, sparse_k=k, repetition=rep
            ).verdict
            att_int8 = extract_weights(
                attack_int8(fp_w), secret=DEMO_SECRET, expected_owner=DEMO_OWNER, sparse_k=k, repetition=rep
            ).verdict
            att_prune30 = extract_weights(
                attack_prune(fp_w, 0.30), secret=DEMO_SECRET, expected_owner=DEMO_OWNER, sparse_k=k, repetition=rep
            ).verdict
            att_noise01 = extract_weights(
                attack_gaussian_noise(fp_w, 0.1), secret=DEMO_SECRET, expected_owner=DEMO_OWNER, sparse_k=k, repetition=rep
            ).verdict

            rows.append(
                {
                    "k": k,
                    "repetition": rep,
                    "projections": projections,
                    "overlapFactor": round(overlap, 4),
                    "relL2Change": round(emb_lstsq.rel_l2_change, 6),
                    "greedyRelL2Change": round(emb_greedy.rel_l2_change, 6),
                    "maxAbsDelta": round(emb_lstsq.max_abs_delta, 6),
                    "accuracyDropPctPts": round(acc_drop_pp, 4),
                    "iterations": emb_lstsq.iterations,
                    "greedyIterations": emb_greedy.iterations,
                    "attacks": {
                        "fp16_cast": att_fp16,
                        "int8_quantize": att_int8,
                        "prune_0.30": att_prune30,
                        "noise_0.1std": att_noise01,
                    },
                }
            )

    out_path = Path(__file__).resolve().parent / "sweep_results.json"
    payload = {
        "schema": "HelixSign-ModelFP-Sweep-v1",
        "weightCount": emb_lstsq.weight_count,
        "margin": DEFAULT_MARGIN,
        "accuracyBefore": round(acc_before, 6),
        "rows": rows,
    }
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return payload


if __name__ == "__main__":
    res = run_sweep()
    header = (
        f"{'R':>2} {'k':>4} {'projs':>5} {'overlap':>7} {'lstsqL2':>9} {'greedyL2':>9} "
        f"{'maxAbs':>8} {'drop(pp)':>8} {'it':>3} {'fp16':>9} {'int8':>9} {'prune.3':>9} {'noise.1':>9}"
    )
    print(header)
    print("-" * len(header))
    for r in res["rows"]:
        a = r["attacks"]
        print(
            f"{r['repetition']:>2} {r['k']:>4} {r['projections']:>5} {r['overlapFactor']:>7.2f} "
            f"{r['relL2Change']:>9.6f} {r['greedyRelL2Change']:>9.6f} "
            f"{r['maxAbsDelta']:>8.5f} {r['accuracyDropPctPts']:>8.3f} {r['iterations']:>3} "
            f"{a['fp16_cast']:>9} {a['int8_quantize']:>9} {a['prune_0.30']:>9} {a['noise_0.1std']:>9}"
        )
