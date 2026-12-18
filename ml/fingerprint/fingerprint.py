"""White-box spread-spectrum weight fingerprinting (NumPy + stdlib).

Bit-exact specification for TypeScript parity:
1. Key Schedule (HKDF-SHA256):
   - salt = UTF-8("HelixSign-ModelFP-v1")
   - prk = HMAC-SHA256(key=salt, msg=UTF-8(secret))
   - proj_key = HMAC-SHA256(key=prk, msg=UTF-8("projection") + b"\\x01")  (32 bytes)
   - mac_key  = HMAC-SHA256(key=prk, msg=UTF-8("mac") + b"\\x01")         (32 bytes)
2. Deterministic Counter-Mode PRNG:
   - Per projection vector index j (0 <= j < TOTAL_PROJECTIONS):
     seed_j = HMAC-SHA256(key=proj_key, msg=struct.pack(">I", j))        (32 bytes)
   - Block c (c = 0, 1, 2, ...):
     block = SHA-256(seed_j + struct.pack(">I", c))                      (32 bytes)
   - Each 32-byte block is unpacked as 8 big-endian uint32 values:
     struct.unpack(">8I", block).
3. Sparse Projection Vector X_j (length n = total 2-D weight count):
   - k = min(n, 64) unique coordinates sampled without replacement:
     draw uint32 u_idx -> idx = u_idx % n; if idx not yet chosen, add idx and
     draw uint32 u_sgn -> val = (+1.0 if (u_sgn & 1) == 0 else -1.0) / sqrt(k).
     Note: ||X_j||_2^2 = 1.0 exactly.
4. Payload (64 bits, big-endian bit order per byte, MSB first):
   - owner_id = SHA-256(UTF-8(owner))[:4]
   - mac_tag  = HMAC-SHA256(key=mac_key, msg=owner_id)[:4]
   - payload  = owner_id + mac_tag  (8 bytes = 64 bits)
   - Protected by R=1 (64 projections, one per payload bit).
"""

from __future__ import annotations

import hashlib
import hmac
import math
import struct
from dataclasses import dataclass
from typing import Dict, List, Mapping, Optional, Tuple

import numpy as np

PAYLOAD_BITS = 64
REPETITION = 1
TOTAL_PROJECTIONS = PAYLOAD_BITS * REPETITION
SPARSE_K = 64
DEFAULT_MARGIN = 0.06
# Margins are compared with this slack so an exactly-met constraint counts as met.
MARGIN_TOL = 1e-9
HKDF_SALT = b"HelixSign-ModelFP-v1"


def derive_subkeys(secret: str) -> Tuple[bytes, bytes]:
    """Derive (proj_key, mac_key) via HKDF-SHA256."""
    prk = hmac.new(HKDF_SALT, secret.encode("utf-8"), hashlib.sha256).digest()
    proj_key = hmac.new(prk, b"projection\x01", hashlib.sha256).digest()
    mac_key = hmac.new(prk, b"mac\x01", hashlib.sha256).digest()
    return proj_key, mac_key


class CounterPrng:
    """Deterministic SHA-256 counter-mode PRNG yielding big-endian uint32s."""

    def __init__(self, seed32: bytes) -> None:
        self.seed32 = seed32
        self.counter = 0
        self.pool: List[int] = []
        self.pos = 0

    def next_u32(self) -> int:
        if self.pos >= len(self.pool):
            block = hashlib.sha256(self.seed32 + struct.pack(">I", self.counter)).digest()
            self.counter += 1
            self.pool = list(struct.unpack(">8I", block))
            self.pos = 0
        val = self.pool[self.pos]
        self.pos += 1
        return val


def bytes_to_bits(data: bytes) -> List[int]:
    bits: List[int] = []
    for byte in data:
        for shift in range(7, -1, -1):
            bits.append((byte >> shift) & 1)
    return bits


def bits_to_bytes(bits: List[int]) -> bytes:
    out = bytearray(len(bits) // 8)
    for i in range(len(out)):
        val = 0
        for b in range(8):
            val = (val << 1) | (bits[i * 8 + b] & 1)
        out[i] = val
    return bytes(out)


def select_2d_tensor_names(weights: Mapping[str, np.ndarray]) -> List[str]:
    """Return sorted names of all 2-D weight matrices (skipping 1-D biases)."""
    return sorted(k for k, v in weights.items() if np.asarray(v).ndim == 2)


def flatten_2d_weights(weights: Mapping[str, np.ndarray], names: List[str]) -> np.ndarray:
    if not names:
        return np.zeros(0, dtype=np.float32)
    return np.concatenate([np.asarray(weights[k], dtype=np.float32).ravel(order="C") for k in names])


def unflatten_2d_weights(
    weights: Mapping[str, np.ndarray], names: List[str], flat: np.ndarray
) -> Dict[str, np.ndarray]:
    out = {k: np.asarray(v, dtype=np.float32).copy() for k, v in weights.items()}
    offset = 0
    for k in names:
        shape = out[k].shape
        size = int(np.prod(shape))
        out[k] = flat[offset : offset + size].reshape(shape, order="C").astype(np.float32)
        offset += size
    return out


def build_projection_vector(
    proj_key: bytes, proj_index: int, n: int, k: int = SPARSE_K
) -> Tuple[np.ndarray, np.ndarray]:
    """Build sparse (indices, values) for projection j in R^n with ||X_j||_2 = 1."""
    k_eff = min(n, k)
    seed_j = hmac.new(proj_key, struct.pack(">I", proj_index), hashlib.sha256).digest()
    prng = CounterPrng(seed_j)
    used = set()
    indices = np.empty(k_eff, dtype=np.int64)
    values = np.empty(k_eff, dtype=np.float32)
    scale = np.float32(1.0 / math.sqrt(k_eff))

    filled = 0
    while filled < k_eff:
        idx = prng.next_u32() % n
        if idx in used:
            continue
        used.add(idx)
        sgn = prng.next_u32()
        indices[filled] = idx
        values[filled] = scale if (sgn & 1) == 0 else -scale
        filled += 1
    return indices, values


@dataclass
class EmbedReport:
    weights: Dict[str, np.ndarray]
    payload: bytes
    payload_bits: List[int]
    selected_tensors: List[str]
    weight_count: int
    max_abs_delta: float
    rel_l2_change: float
    iterations: int
    min_margin: float


@dataclass
class ExtractReport:
    bits: List[int]
    payload: bytes
    margins: List[float]
    ber: float
    mac_valid: bool
    owner_matches: bool
    verdict: str
    mean_abs_margin: float


def embed_weights(
    weights: Mapping[str, np.ndarray],
    owner: str,
    secret: str,
    margin: float = DEFAULT_MARGIN,
    max_iters: int = 60,
    sparse_k: int = SPARSE_K,
    repetition: int = REPETITION,
    solver: str = "lstsq",
) -> EmbedReport:
    """Embed a 64-bit keyed spread-spectrum watermark into 2-D weight matrices."""
    proj_key, mac_key = derive_subkeys(secret)
    names = select_2d_tensor_names(weights)
    w_orig = flatten_2d_weights(weights, names).astype(np.float64)
    n = len(w_orig)
    if n == 0:
        raise ValueError("No 2-D weight tensors found for fingerprinting.")

    owner_id = hashlib.sha256(owner.encode("utf-8")).digest()[:4]
    mac_tag = hmac.new(mac_key, owner_id, hashlib.sha256).digest()[:4]
    payload = owner_id + mac_tag
    bits = bytes_to_bits(payload)

    total_projs = PAYLOAD_BITS * repetition
    projections = [build_projection_vector(proj_key, j, n, k=sparse_k) for j in range(total_projs)]
    targets = [1.0 if bits[j // repetition] == 1 else -1.0 for j in range(total_projs)]

    w = w_orig.copy()
    iters = 0
    if solver == "greedy":
        for it in range(1, max_iters + 1):
            iters = it
            violations = 0
            for j, (idx, vals) in enumerate(projections):
                b_j = targets[j]
                proj = float(np.dot(w[idx], vals.astype(np.float64)))
                # Tolerance: a margin met exactly still fails a bare `<` once float
                # error creeps in, so the loop spins to max_iters taking zero-size steps.
                if b_j * proj < margin - MARGIN_TOL:
                    violations += 1
                    step = (b_j * margin - proj)  # ||X_j||^2 == 1.0
                    w[idx] += step * vals.astype(np.float64)
            if violations == 0:
                break
    elif solver == "lstsq":
        # Pre-compute dense signed constraint matrix S (total_projs x n) or build rows on demand.
        # Active-set joint least squares: min ||w - w_orig||^2 s.t. t_j (X_j^T w) >= margin.
        active_set: List[int] = []
        active_seen = set()
        for it in range(1, max_iters + 1):
            violated: List[int] = []
            for j, (idx, vals) in enumerate(projections):
                b_j = targets[j]
                proj = float(np.dot(w[idx], vals.astype(np.float64)))
                if b_j * proj < margin - MARGIN_TOL:
                    violated.append(j)
            if not violated:
                break
            added = False
            for j in violated:
                if j not in active_seen:
                    active_seen.add(j)
                    active_set.append(j)
                    added = True
            if not added:
                break
            iters = it
            m_act = len(active_set)
            X_act = np.zeros((m_act, n), dtype=np.float64)
            rhs = np.empty(m_act, dtype=np.float64)
            for row_i, j in enumerate(active_set):
                idx, vals = projections[j]
                b_j = targets[j]
                X_act[row_i, idx] = b_j * vals.astype(np.float64)
                rhs[row_i] = margin - b_j * float(np.dot(w_orig[idx], vals.astype(np.float64)))
            # Normal equations: (X_act @ X_act.T) @ lam = rhs, delta = X_act.T @ lam
            gram = X_act @ X_act.T
            lam, _, _, _ = np.linalg.lstsq(gram, rhs, rcond=None)
            w = w_orig + X_act.T @ lam
    else:
        raise ValueError(f"Unknown solver: {solver}")

    min_margin = min(
        targets[j] * float(np.dot(w[idx], vals.astype(np.float64)))
        for j, (idx, vals) in enumerate(projections)
    )
    w_f32 = w.astype(np.float32)
    diff = w_f32.astype(np.float64) - w_orig
    max_abs_delta = float(np.max(np.abs(diff)))
    orig_norm = float(np.linalg.norm(w_orig)) or 1.0
    rel_l2_change = float(np.linalg.norm(diff)) / orig_norm

    updated = unflatten_2d_weights(weights, names, w_f32)
    return EmbedReport(
        weights=updated,
        payload=payload,
        payload_bits=bits,
        selected_tensors=names,
        weight_count=n,
        max_abs_delta=max_abs_delta,
        rel_l2_change=rel_l2_change,
        iterations=iters,
        min_margin=float(min_margin),
    )


def extract_weights(
    weights: Mapping[str, np.ndarray],
    secret: str,
    expected_owner: Optional[str] = None,
    sparse_k: int = SPARSE_K,
    repetition: int = REPETITION,
) -> ExtractReport:
    """Extract and verify the 64-bit spread-spectrum watermark from 2-D weight matrices."""
    proj_key, mac_key = derive_subkeys(secret)
    names = select_2d_tensor_names(weights)
    w = flatten_2d_weights(weights, names).astype(np.float64)
    n = len(w)
    if n == 0:
        return ExtractReport(
            bits=[0] * PAYLOAD_BITS,
            payload=b"\x00" * 8,
            margins=[0.0] * PAYLOAD_BITS,
            ber=1.0,
            mac_valid=False,
            owner_matches=False,
            verdict="NOT_FOUND",
            mean_abs_margin=0.0,
        )

    total_projs = PAYLOAD_BITS * repetition
    raw_projs: List[float] = []
    for j in range(total_projs):
        idx, vals = build_projection_vector(proj_key, j, n, k=sparse_k)
        raw_projs.append(float(np.dot(w[idx], vals.astype(np.float64))))

    decoded_bits: List[int] = []
    bit_margins: List[float] = []
    disagreements = 0
    for b_idx in range(PAYLOAD_BITS):
        group = raw_projs[b_idx * repetition : (b_idx + 1) * repetition]
        votes_one = sum(1 for p in group if p >= 0.0)
        bit = 1 if votes_one > repetition / 2 else 0
        decoded_bits.append(bit)
        sgn = 1.0 if bit == 1 else -1.0
        bit_margins.append(float(np.mean([sgn * p for p in group])))
        for p in group:
            if (1 if p >= 0.0 else 0) != bit:
                disagreements += 1

    payload = bits_to_bytes(decoded_bits)
    owner_id = payload[:4]
    mac_tag = payload[4:8]
    expected_mac = hmac.new(mac_key, owner_id, hashlib.sha256).digest()[:4]
    mac_valid = hmac.compare_digest(mac_tag, expected_mac)

    owner_matches = False
    if expected_owner is not None:
        exp_id = hashlib.sha256(expected_owner.encode("utf-8")).digest()[:4]
        owner_matches = hmac.compare_digest(owner_id, exp_id)

    ber = disagreements / total_projs
    mean_abs_margin = float(np.mean(np.abs(bit_margins)))

    if mac_valid and (expected_owner is None or owner_matches):
        verdict = "VERIFIED"
    elif mac_valid and not owner_matches:
        verdict = "TAMPERED"
    elif repetition > 1 and ber < 0.15 and mean_abs_margin > 0.05:
        verdict = "TAMPERED"
    else:
        verdict = "NOT_FOUND"

    return ExtractReport(
        bits=decoded_bits,
        payload=payload,
        margins=bit_margins,
        ber=float(ber),
        mac_valid=mac_valid,
        owner_matches=owner_matches,
        verdict=verdict,
        mean_abs_margin=mean_abs_margin,
    )


if __name__ == "__main__":
    import json
    import sys
    from .safetensors_io import load_safetensors

    if len(sys.argv) >= 4 and sys.argv[1] == "extract":
        fpath = sys.argv[2]
        sec = sys.argv[3]
        exp_owner = sys.argv[4] if len(sys.argv) >= 5 else None
        w, _ = load_safetensors(fpath)
        rep = extract_weights(w, secret=sec, expected_owner=exp_owner)
        print(
            json.dumps(
                {
                    "verdict": rep.verdict,
                    "macValid": rep.mac_valid,
                    "ber": rep.ber,
                    "ownerIdHex": rep.payload[:4].hex(),
                    "payloadHex": rep.payload.hex(),
                }
            )
        )
