"""Pure Python + NumPy reader/writer for the Safetensors binary format.

Supports F32, F16, and BF16 little-endian tensors plus __metadata__ preservation.
"""

from __future__ import annotations

import json
import struct
from pathlib import Path
from typing import Dict, Mapping, Optional, Tuple

import numpy as np


def float32_to_bf16_bits(arr: np.ndarray) -> np.ndarray:
    """Convert a float32 array to uint16 BF16 bit patterns (round-to-nearest-even)."""
    f32 = np.asarray(arr, dtype="<f4")
    u32 = f32.view(np.uint32)
    # Round-to-nearest-even on bit 16, avoiding NaN corruption
    is_nan = (u32 & 0x7FFFFFFF) > 0x7F800000
    rounding_bias = np.uint32(0x7FFF) + ((u32 >> np.uint32(16)) & np.uint32(1))
    rounded = np.where(is_nan, u32 | np.uint32(0x00400000), u32 + rounding_bias)
    return (rounded >> np.uint32(16)).astype("<u2")


def bf16_bits_to_float32(bits: np.ndarray) -> np.ndarray:
    """Convert uint16 BF16 bit patterns back to float32."""
    u16 = np.asarray(bits, dtype="<u2")
    u32 = u16.astype(np.uint32) << np.uint32(16)
    return u32.view("<f4")


def _infer_dtype_code(arr: np.ndarray, requested: Optional[str]) -> str:
    if requested is not None:
        code = requested.upper()
        if code not in ("F32", "F16", "BF16"):
            raise ValueError(f"Unsupported safetensors dtype: {requested}")
        return code
    if arr.dtype == np.float16:
        return "F16"
    if arr.dtype == np.float32:
        return "F32"
    raise ValueError(f"Unsupported numpy dtype {arr.dtype}; specify dtypes explicitly or cast to float32/float16.")


def _encode_tensor_bytes(arr: np.ndarray, code: str) -> bytes:
    c_arr = np.ascontiguousarray(arr)
    if code == "F32":
        return c_arr.astype("<f4", copy=False).tobytes(order="C")
    if code == "F16":
        return c_arr.astype("<f2", copy=False).tobytes(order="C")
    if code == "BF16":
        return float32_to_bf16_bits(c_arr.astype("<f4", copy=False)).tobytes(order="C")
    raise ValueError(f"Unsupported dtype code: {code}")


def _decode_tensor_bytes(raw: bytes, code: str, shape: list[int]) -> np.ndarray:
    if code == "F32":
        return np.frombuffer(raw, dtype="<f4").reshape(shape).copy()
    if code == "F16":
        return np.frombuffer(raw, dtype="<f2").reshape(shape).copy()
    if code == "BF16":
        bits = np.frombuffer(raw, dtype="<u2").reshape(shape)
        return bf16_bits_to_float32(bits).copy()
    raise ValueError(f"Unsupported safetensors dtype: {code}")


def dumps_safetensors(
    tensors: Mapping[str, np.ndarray],
    metadata: Optional[Mapping[str, str]] = None,
    dtypes: Optional[Mapping[str, str]] = None,
) -> bytes:
    """Serialize tensors and optional string metadata into safetensors bytes."""
    header: Dict[str, object] = {}
    if metadata:
        header["__metadata__"] = {str(k): str(v) for k, v in metadata.items()}

    chunks: list[bytes] = []
    offset = 0
    for name in sorted(tensors.keys()):
        arr = np.asarray(tensors[name])
        code = _infer_dtype_code(arr, dtypes.get(name) if dtypes else None)
        raw = _encode_tensor_bytes(arr, code)
        end = offset + len(raw)
        header[name] = {
            "dtype": code,
            "shape": list(arr.shape),
            "data_offsets": [offset, end],
        }
        chunks.append(raw)
        offset = end

    header_bytes = json.dumps(header, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    pad = (-len(header_bytes)) % 8
    if pad:
        header_bytes += b" " * pad

    return struct.pack("<Q", len(header_bytes)) + header_bytes + b"".join(chunks)


def loads_safetensors(data: bytes) -> Tuple[Dict[str, np.ndarray], Dict[str, str]]:
    """Deserialize safetensors bytes into (tensors, metadata)."""
    if len(data) < 8:
        raise ValueError("Invalid safetensors buffer: shorter than 8-byte header length.")
    (header_len,) = struct.unpack("<Q", data[:8])
    header_end = 8 + header_len
    if header_end > len(data):
        raise ValueError("Invalid safetensors buffer: header length exceeds buffer size.")

    header = json.loads(data[8:header_end].decode("utf-8"))
    metadata = {str(k): str(v) for k, v in header.get("__metadata__", {}).items()}
    payload = data[header_end:]

    tensors: Dict[str, np.ndarray] = {}
    for name, info in header.items():
        if name == "__metadata__":
            continue
        code = info["dtype"]
        shape = [int(d) for d in info["shape"]]
        start, end = int(info["data_offsets"][0]), int(info["data_offsets"][1])
        tensors[name] = _decode_tensor_bytes(payload[start:end], code, shape)
    return tensors, metadata


def save_safetensors(
    path: str | Path,
    tensors: Mapping[str, np.ndarray],
    metadata: Optional[Mapping[str, str]] = None,
    dtypes: Optional[Mapping[str, str]] = None,
) -> Path:
    out_path = Path(path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(dumps_safetensors(tensors, metadata=metadata, dtypes=dtypes))
    return out_path


def load_safetensors(path: str | Path) -> Tuple[Dict[str, np.ndarray], Dict[str, str]]:
    return loads_safetensors(Path(path).read_bytes())
