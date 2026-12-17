"""Tests for ml/fingerprint safetensors IO and baseline MLP training."""

from __future__ import annotations

import struct
import sys
import tempfile
from pathlib import Path

# Runnable directly (`python ml/fingerprint/test_fingerprint.py`), not only via -m.
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

import numpy as np

from ml.fingerprint.safetensors_io import (
    bf16_bits_to_float32,
    dumps_safetensors,
    float32_to_bf16_bits,
    load_safetensors,
    loads_safetensors,
    save_safetensors,
)
from ml.fingerprint.fingerprint import DEFAULT_MARGIN, embed_weights, extract_weights
from ml.fingerprint.train_tiny import evaluate_accuracy, load_digits_split, train_baseline


def test_safetensors_roundtrip_bit_exact() -> None:
    rng = np.random.default_rng(123)
    w32 = rng.normal(size=(16, 8)).astype(np.float32)
    w16 = rng.normal(size=(4, 5)).astype(np.float16)
    meta = {"owner": "Acme Bio", "seed": "42"}

    raw = dumps_safetensors({"w32": w32, "w16": w16}, metadata=meta)
    (hdr_len,) = struct.unpack("<Q", raw[:8])
    assert hdr_len % 8 == 0
    assert len(raw) > 8 + hdr_len

    loaded, loaded_meta = loads_safetensors(raw)
    assert loaded_meta == meta
    assert np.array_equal(loaded["w32"].view(np.uint32), w32.view(np.uint32))
    assert np.array_equal(loaded["w16"].view(np.uint16), w16.view(np.uint16))

    with tempfile.TemporaryDirectory() as tmp:
        p = Path(tmp) / "test.safetensors"
        save_safetensors(p, {"w32": w32}, metadata=meta)
        from_disk, disk_meta = load_safetensors(p)
        assert disk_meta == meta
        assert np.array_equal(from_disk["w32"].view(np.uint32), w32.view(np.uint32))


def test_bf16_conversion_and_roundtrip() -> None:
    vals = np.array([0.0, 1.0, -2.5, 3.140625, -128.0], dtype=np.float32)
    bits = float32_to_bf16_bits(vals)
    restored = bf16_bits_to_float32(bits)
    assert np.allclose(restored, vals, atol=1e-2)
    assert restored[0] == 0.0 and restored[1] == 1.0 and restored[2] == -2.5

    raw = dumps_safetensors({"bf": vals}, dtypes={"bf": "BF16"})
    loaded, _ = loads_safetensors(raw)
    assert loaded["bf"].dtype == np.float32
    assert np.array_equal(loaded["bf"].view(np.uint32), restored.view(np.uint32))


def test_training_reproducible_with_seed() -> None:
    w1, acc1 = train_baseline(seed=42, epochs=60, out_dir=None)
    w2, acc2 = train_baseline(seed=42, epochs=60, out_dir=None)
    assert acc1 > 0.90, f"Expected > 90% accuracy, got {acc1:.4f}"
    assert acc1 == acc2
    for k in w1:
        assert np.array_equal(w1[k].view(np.uint32), w2[k].view(np.uint32))


def test_fingerprint_embed_extract_and_wrong_key() -> None:
    weights, acc_before = train_baseline(seed=42, epochs=120, out_dir=None)
    _, _, X_test, y_test = load_digits_split(seed=42)

    emb = embed_weights(weights, owner="Acme Bio", secret="test-fp-secret", margin=DEFAULT_MARGIN)
    acc_after = evaluate_accuracy(X_test, y_test, emb.weights)
    drop_pp = (acc_before - acc_after) * 100.0
    assert drop_pp < 0.5, f"Accuracy dropped by {drop_pp:.3f} pp (>= 0.5 pp)"

    ok_res = extract_weights(emb.weights, secret="test-fp-secret", expected_owner="Acme Bio")
    assert ok_res.verdict == "VERIFIED", f"Expected VERIFIED, got {ok_res.verdict}"
    assert ok_res.mac_valid
    assert ok_res.ber == 0.0

    bad_res = extract_weights(emb.weights, secret="wrong-secret", expected_owner="Acme Bio")
    assert bad_res.verdict == "NOT_FOUND", f"Expected NOT_FOUND, got {bad_res.verdict}"


if __name__ == "__main__":
    test_safetensors_roundtrip_bit_exact()
    test_bf16_conversion_and_roundtrip()
    test_training_reproducible_with_seed()
    test_fingerprint_embed_extract_and_wrong_key()
    print("test_fingerprint.py: all checks passed")
