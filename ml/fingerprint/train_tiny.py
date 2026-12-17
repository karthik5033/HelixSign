"""Train a small NumPy MLP on sklearn's offline load_digits dataset and save as safetensors."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Dict, Tuple

import numpy as np
from sklearn.datasets import load_digits

from .safetensors_io import save_safetensors

OUT_DIR = Path(__file__).resolve().parent / "out"


def _relu(x: np.ndarray) -> np.ndarray:
    return np.maximum(0.0, x)


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits, axis=1, keepdims=True)
    exp = np.exp(shifted)
    return exp / np.sum(exp, axis=1, keepdims=True)


def forward_mlp(X: np.ndarray, weights: Dict[str, np.ndarray]) -> np.ndarray:
    """Run forward pass through 64 -> 64 -> 32 -> 10 ReLU MLP, returning class probabilities."""
    h1 = _relu(X @ weights["fc1.weight"] + weights["fc1.bias"])
    h2 = _relu(h1 @ weights["fc2.weight"] + weights["fc2.bias"])
    logits = h2 @ weights["fc3.weight"] + weights["fc3.bias"]
    return _softmax(logits)


def evaluate_accuracy(X: np.ndarray, y: np.ndarray, weights: Dict[str, np.ndarray]) -> float:
    probs = forward_mlp(X, weights)
    preds = np.argmax(probs, axis=1)
    return float(np.mean(preds == y))


def load_digits_split(seed: int = 42) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    digits = load_digits()
    X = (digits.data.astype(np.float32) / 16.0).astype(np.float32)
    y = digits.target.astype(np.int64)

    rng = np.random.default_rng(seed)
    perm = rng.permutation(len(X))
    split = int(0.8 * len(X))
    train_idx, test_idx = perm[:split], perm[split:]
    return X[train_idx], y[train_idx], X[test_idx], y[test_idx]


def train_baseline(
    seed: int = 42,
    epochs: int = 120,
    batch_size: int = 64,
    lr: float = 3e-3,
    out_dir: Optional[Path] = OUT_DIR,
) -> Tuple[Dict[str, np.ndarray], float]:
    X_train, y_train, X_test, y_test = load_digits_split(seed=seed)
    rng = np.random.default_rng(seed)

    # He initialization for ReLU layers (64 -> 64 -> 32 -> 10)
    weights: Dict[str, np.ndarray] = {
        "fc1.weight": (rng.normal(0, np.sqrt(2.0 / 64), size=(64, 64))).astype(np.float32),
        "fc1.bias": np.zeros(64, dtype=np.float32),
        "fc2.weight": (rng.normal(0, np.sqrt(2.0 / 64), size=(64, 32))).astype(np.float32),
        "fc2.bias": np.zeros(32, dtype=np.float32),
        "fc3.weight": (rng.normal(0, np.sqrt(2.0 / 32), size=(32, 10))).astype(np.float32),
        "fc3.bias": np.zeros(10, dtype=np.float32),
    }

    m = {k: np.zeros_like(v) for k, v in weights.items()}
    v = {k: np.zeros_like(v) for k, v in weights.items()}
    beta1, beta2, eps = 0.9, 0.999, 1e-8
    step = 0
    n_train = len(X_train)

    for _epoch in range(epochs):
        order = rng.permutation(n_train)
        for start in range(0, n_train, batch_size):
            idx = order[start : start + batch_size]
            xb = X_train[idx]
            yb = y_train[idx]
            bs = len(xb)

            # Forward
            z1 = xb @ weights["fc1.weight"] + weights["fc1.bias"]
            h1 = _relu(z1)
            z2 = h1 @ weights["fc2.weight"] + weights["fc2.bias"]
            h2 = _relu(z2)
            logits = h2 @ weights["fc3.weight"] + weights["fc3.bias"]
            probs = _softmax(logits)

            # Cross-entropy gradient
            dlogits = probs.copy()
            dlogits[np.arange(bs), yb] -= 1.0
            dlogits /= bs

            grads: Dict[str, np.ndarray] = {}
            grads["fc3.weight"] = (h2.T @ dlogits).astype(np.float32)
            grads["fc3.bias"] = np.sum(dlogits, axis=0).astype(np.float32)

            dh2 = dlogits @ weights["fc3.weight"].T
            dz2 = dh2 * (z2 > 0)
            grads["fc2.weight"] = (h1.T @ dz2).astype(np.float32)
            grads["fc2.bias"] = np.sum(dz2, axis=0).astype(np.float32)

            dh1 = dz2 @ weights["fc2.weight"].T
            dz1 = dh1 * (z1 > 0)
            grads["fc1.weight"] = (xb.T @ dz1).astype(np.float32)
            grads["fc1.bias"] = np.sum(dz1, axis=0).astype(np.float32)

            # Adam update
            step += 1
            for k in weights:
                g = grads[k]
                m[k] = beta1 * m[k] + (1.0 - beta1) * g
                v[k] = beta2 * v[k] + (1.0 - beta2) * (g * g)
                m_hat = m[k] / (1.0 - beta1**step)
                v_hat = v[k] / (1.0 - beta2**step)
                weights[k] = (weights[k] - lr * m_hat / (np.sqrt(v_hat) + eps)).astype(np.float32)

    test_acc = evaluate_accuracy(X_test, y_test, weights)

    if out_dir is not None:
        out_path = Path(out_dir)
        out_path.mkdir(parents=True, exist_ok=True)
        save_safetensors(
            out_path / "baseline.safetensors",
            weights,
            metadata={
                "dataset": "sklearn.load_digits",
                "arch": "64-64-32-10",
                "seed": str(seed),
                "test_accuracy": f"{test_acc:.6f}",
            },
        )
        (out_path / "digits_test.json").write_text(
            json.dumps(
                {
                    "dataset": "sklearn.load_digits",
                    "seed": seed,
                    "test_accuracy": test_acc,
                    "X_test": X_test.tolist(),
                    "y_test": y_test.tolist(),
                }
            ),
            encoding="utf-8",
        )

    return weights, test_acc


if __name__ == "__main__":
    _, acc = train_baseline()
    print(f"Baseline digits MLP test accuracy: {acc * 100:.2f}%")
