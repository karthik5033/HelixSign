"""Run fingerprint embedding + attack experiments and export artifacts for the frontend."""

from __future__ import annotations

import json
import shutil
from pathlib import Path
from typing import Any, Dict, List

from .attacks import (
    attack_bf16,
    attack_finetune,
    attack_fp16,
    attack_gaussian_noise,
    attack_int8,
    attack_prune,
    attack_rename_reorder,
)
from .fingerprint import (
    DEFAULT_MARGIN,
    SPARSE_K,
    build_projection_vector,
    derive_subkeys,
    embed_weights,
    extract_weights,
)
from .safetensors_io import load_safetensors, save_safetensors
from .train_tiny import OUT_DIR, evaluate_accuracy, load_digits_split, train_baseline

DEMO_OWNER = "Acme Bio"
DEMO_SECRET = "helixsign-model-demo-key"

REPO_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_MODEL_DIR = REPO_ROOT / "frontend" / "public" / "samples" / "model"


def run_all() -> Dict[str, Any]:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    baseline_path = OUT_DIR / "baseline.safetensors"
    if not baseline_path.exists():
        train_baseline(seed=42, out_dir=OUT_DIR)

    base_weights, _ = load_safetensors(baseline_path)
    _, _, X_test, y_test = load_digits_split(seed=42)
    acc_before = evaluate_accuracy(X_test, y_test, base_weights)

    emb = embed_weights(base_weights, owner=DEMO_OWNER, secret=DEMO_SECRET, margin=DEFAULT_MARGIN)
    fp_weights = emb.weights
    acc_after = evaluate_accuracy(X_test, y_test, fp_weights)
    ext_clean = extract_weights(fp_weights, secret=DEMO_SECRET, expected_owner=DEMO_OWNER)

    fp_path = OUT_DIR / "fingerprinted.safetensors"
    save_safetensors(
        fp_path,
        fp_weights,
        metadata={
            "dataset": "sklearn.load_digits",
            "arch": "64-64-32-10",
            "owner": DEMO_OWNER,
            "margin": str(DEFAULT_MARGIN),
            "test_accuracy": f"{acc_after:.6f}",
        },
    )

    def eval_attack(name: str, params: str, w_att: Dict[str, Any], secret: str = DEMO_SECRET, renamed: bool = False):
        if renamed:
            # Evaluate accuracy using renamed keys mapped back
            acc = evaluate_accuracy(
                X_test,
                y_test,
                {
                    "fc1.weight": w_att["layer_a.weight"],
                    "fc1.bias": w_att["layer_a.bias"],
                    "fc2.weight": w_att["layer_b.weight"],
                    "fc2.bias": w_att["layer_b.bias"],
                    "fc3.weight": w_att["layer_c.weight"],
                    "fc3.bias": w_att["layer_c.bias"],
                },
            )
        else:
            acc = evaluate_accuracy(X_test, y_test, w_att)
        rep = extract_weights(w_att, secret=secret, expected_owner=DEMO_OWNER)
        bit_matches = sum(1 for a, b in zip(rep.bits, emb.payload_bits) if a == b)
        payload_ber = 1.0 - (bit_matches / len(emb.payload_bits))
        return {
            "attack": name,
            "params": params,
            "accuracy": round(acc, 6),
            "payloadBer": round(payload_ber, 6),
            "projectionBer": round(rep.ber, 6),
            "macValid": rep.mac_valid,
            "ownerMatches": rep.owner_matches,
            "verdict": rep.verdict,
            "meanAbsMargin": round(rep.mean_abs_margin, 6),
        }

    attack_rows: List[Dict[str, Any]] = [
        eval_attack("clean", "none", fp_weights),
        eval_attack("fp16_cast", "float16 -> float32", attack_fp16(fp_weights)),
        eval_attack("bf16_cast", "bfloat16 -> float32", attack_bf16(fp_weights)),
        eval_attack("int8_quantize", "symmetric per-tensor", attack_int8(fp_weights)),
        eval_attack("prune_magnitude", "fraction=0.10", attack_prune(fp_weights, 0.10)),
        eval_attack("prune_magnitude", "fraction=0.30", attack_prune(fp_weights, 0.30)),
        eval_attack("prune_magnitude", "fraction=0.50", attack_prune(fp_weights, 0.50)),
        eval_attack("gaussian_noise", "sigma=0.1*std", attack_gaussian_noise(fp_weights, 0.1)),
        eval_attack("gaussian_noise", "sigma=0.5*std", attack_gaussian_noise(fp_weights, 0.5)),
        eval_attack("gaussian_noise", "sigma=1.0*std", attack_gaussian_noise(fp_weights, 1.0)),
        eval_attack("fine_tune", "steps=50", attack_finetune(fp_weights, 50)),
        eval_attack("fine_tune", "steps=200", attack_finetune(fp_weights, 200)),
        eval_attack("fine_tune", "steps=1000", attack_finetune(fp_weights, 1000)),
        eval_attack("rename_reorder", "renamed + reversed keys", attack_rename_reorder(fp_weights), renamed=True),
        eval_attack("wrong_key", "secret=wrong-key", fp_weights, secret="wrong-key"),
    ]

    results = {
        "schema": "HelixSign-ModelFP-Results-v1",
        "dataset": "sklearn.load_digits",
        "architecture": "64-64-32-10",
        "owner": DEMO_OWNER,
        "selectedTensors": emb.selected_tensors,
        "weightCount": emb.weight_count,
        "payloadBits": len(emb.payload_bits),
        "sparseK": min(emb.weight_count, SPARSE_K),
        "margin": DEFAULT_MARGIN,
        "accuracyBefore": round(acc_before, 6),
        "accuracyAfter": round(acc_after, 6),
        "accuracyDropPctPts": round((acc_before - acc_after) * 100.0, 4),
        "maxAbsDelta": round(emb.max_abs_delta, 6),
        "relL2Change": round(emb.rel_l2_change, 6),
        "iterations": emb.iterations,
        "cleanVerdict": ext_clean.verdict,
        "attacks": attack_rows,
    }

    FRONTEND_MODEL_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(baseline_path, FRONTEND_MODEL_DIR / "baseline.safetensors")
    shutil.copy2(fp_path, FRONTEND_MODEL_DIR / "fingerprinted.safetensors")
    shutil.copy2(OUT_DIR / "digits_test.json", FRONTEND_MODEL_DIR / "digits_test.json")
    (FRONTEND_MODEL_DIR / "results.json").write_text(json.dumps(results, indent=2), encoding="utf-8")

    # Cross-check vector for TypeScript parity
    proj_key, _ = derive_subkeys(DEMO_SECRET)
    idx0, val0 = build_projection_vector(proj_key, 0, emb.weight_count)
    crosscheck = {
        "owner": DEMO_OWNER,
        "secret": DEMO_SECRET,
        "weightCount": emb.weight_count,
        "expectedPayloadHex": emb.payload.hex(),
        "expectedPayloadBits": emb.payload_bits,
        "proj0First16Indices": idx0[:16].tolist(),
        "proj0First16Values": [float(x) for x in val0[:16]],
    }
    (FRONTEND_MODEL_DIR / "crosscheck.json").write_text(json.dumps(crosscheck, indent=2), encoding="utf-8")
    return results


if __name__ == "__main__":
    res = run_all()
    print(
        f"Accuracy before={res['accuracyBefore']*100:.2f}% after={res['accuracyAfter']*100:.2f}% "
        f"(drop={res['accuracyDropPctPts']:.3f} pp), relL2={res['relL2Change']:.4f}"
    )
    for row in res["attacks"]:
        print(
            f"  {row['attack']:16s} {row['params']:22s} acc={row['accuracy']*100:5.2f}% "
            f"BER={row['payloadBer']*100:5.1f}% verdict={row['verdict']}"
        )
