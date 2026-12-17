"""Post-embedding attacks for evaluating weight fingerprint robustness."""

from __future__ import annotations

from typing import Dict, Mapping

import numpy as np

from .safetensors_io import bf16_bits_to_float32, float32_to_bf16_bits
from .train_tiny import _relu, _softmax, load_digits_split


def _clone(weights: Mapping[str, np.ndarray]) -> Dict[str, np.ndarray]:
    return {k: np.asarray(v, dtype=np.float32).copy() for k, v in weights.items()}


def attack_fp16(weights: Mapping[str, np.ndarray]) -> Dict[str, np.ndarray]:
    out = _clone(weights)
    for k, v in out.items():
        if v.ndim == 2:
            out[k] = v.astype(np.float16).astype(np.float32)
    return out


def attack_bf16(weights: Mapping[str, np.ndarray]) -> Dict[str, np.ndarray]:
    out = _clone(weights)
    for k, v in out.items():
        if v.ndim == 2:
            out[k] = bf16_bits_to_float32(float32_to_bf16_bits(v))
    return out


def attack_int8(weights: Mapping[str, np.ndarray]) -> Dict[str, np.ndarray]:
    out = _clone(weights)
    for k, v in out.items():
        if v.ndim == 2:
            max_abs = float(np.max(np.abs(v)))
            scale = max_abs / 127.0 if max_abs > 0 else 1.0
            q = np.clip(np.round(v / scale), -127, 127)
            out[k] = (q * scale).astype(np.float32)
    return out


def attack_prune(weights: Mapping[str, np.ndarray], fraction: float) -> Dict[str, np.ndarray]:
    out = _clone(weights)
    for k, v in out.items():
        if v.ndim == 2:
            thresh = np.quantile(np.abs(v), fraction)
            mask = np.abs(v) >= thresh
            out[k] = (v * mask).astype(np.float32)
    return out


def attack_gaussian_noise(
    weights: Mapping[str, np.ndarray], sigma_mult: float, seed: int = 101
) -> Dict[str, np.ndarray]:
    rng = np.random.default_rng(seed)
    out = _clone(weights)
    for k, v in out.items():
        if v.ndim == 2:
            std = float(np.std(v))
            noise = rng.normal(0.0, sigma_mult * std, size=v.shape).astype(np.float32)
            out[k] = (v + noise).astype(np.float32)
    return out


def attack_finetune(
    weights: Mapping[str, np.ndarray], steps: int, seed: int = 42, batch_size: int = 64, lr: float = 1e-3
) -> Dict[str, np.ndarray]:
    X_train, y_train, _, _ = load_digits_split(seed=seed)
    rng = np.random.default_rng(seed + 99)
    out = _clone(weights)
    m = {k: np.zeros_like(v) for k, v in out.items()}
    v = {k: np.zeros_like(v) for k, v in out.items()}
    beta1, beta2, eps = 0.9, 0.999, 1e-8
    n_train = len(X_train)

    for step in range(1, steps + 1):
        idx = rng.integers(0, n_train, size=batch_size)
        xb = X_train[idx]
        yb = y_train[idx]

        z1 = xb @ out["fc1.weight"] + out["fc1.bias"]
        h1 = _relu(z1)
        z2 = h1 @ out["fc2.weight"] + out["fc2.bias"]
        h2 = _relu(z2)
        logits = h2 @ out["fc3.weight"] + out["fc3.bias"]
        probs = _softmax(logits)

        dlogits = probs.copy()
        dlogits[np.arange(batch_size), yb] -= 1.0
        dlogits /= batch_size

        grads: Dict[str, np.ndarray] = {}
        grads["fc3.weight"] = (h2.T @ dlogits).astype(np.float32)
        grads["fc3.bias"] = np.sum(dlogits, axis=0).astype(np.float32)

        dh2 = dlogits @ out["fc3.weight"].T
        dz2 = dh2 * (z2 > 0)
        grads["fc2.weight"] = (h1.T @ dz2).astype(np.float32)
        grads["fc2.bias"] = np.sum(dz2, axis=0).astype(np.float32)

        dh1 = dz2 @ out["fc2.weight"].T
        dz1 = dh1 * (z1 > 0)
        grads["fc1.weight"] = (xb.T @ dz1).astype(np.float32)
        grads["fc1.bias"] = np.sum(dz1, axis=0).astype(np.float32)

        for k in out:
            g = grads[k]
            m[k] = beta1 * m[k] + (1.0 - beta1) * g
            v[k] = beta2 * v[k] + (1.0 - beta2) * (g * g)
            m_hat = m[k] / (1.0 - beta1**step)
            v_hat = v[k] / (1.0 - beta2**step)
            out[k] = (out[k] - lr * m_hat / (np.sqrt(v_hat) + eps)).astype(np.float32)

    return out


def attack_rename_reorder(weights: Mapping[str, np.ndarray]) -> Dict[str, np.ndarray]:
    rename_map = {
        "fc1.weight": "layer_a.weight",
        "fc1.bias": "layer_a.bias",
        "fc2.weight": "layer_b.weight",
        "fc2.bias": "layer_b.bias",
        "fc3.weight": "layer_c.weight",
        "fc3.bias": "layer_c.bias",
    }
    items = list(weights.items())[::-1]
    return {rename_map.get(k, k): np.asarray(v, dtype=np.float32).copy() for k, v in items}
