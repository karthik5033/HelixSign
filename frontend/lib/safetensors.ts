/**
 * Pure TypeScript parser/writer for the Safetensors binary format (ArrayBuffer in/out).
 * Supports F32, F16, and BF16 tensor views/conversions, lists I8/I32/I64/U8 as
 * unsupported-but-listed, and preserves header key order and __metadata__ on serialize.
 */

export const MAX_SAFETENSORS_BYTES = 200 * 1024 * 1024; // 200 MB

const DTYPE_BYTES: Record<string, number> = {
  F32: 4,
  F16: 2,
  BF16: 2,
  I8: 1,
  U8: 1,
  I32: 4,
  I64: 8,
};

const SUPPORTED_FLOAT_DTYPES = new Set(["F32", "F16", "BF16"]);

export interface SafetensorEntry {
  name: string;
  dtype: string;
  shape: number[];
  supported: boolean;
  data?: Float32Array;
  rawBytes: Uint8Array;
}

export interface SafetensorsFile {
  headerOrder: string[];
  metadata: Record<string, string>;
  tensors: Record<string, SafetensorEntry>;
}

export interface TensorSummary {
  name: string;
  dtype: string;
  shape: number[];
  params: number;
  supported: boolean;
  min: number | null;
  max: number | null;
  mean: number | null;
  std: number | null;
}

export function float16ToFloat32(h: number): number {
  const sign = (h & 0x8000) << 16;
  const exp = (h & 0x7c00) >> 10;
  const frac = h & 0x03ff;
  let bits: number;
  if (exp === 0) {
    if (frac === 0) {
      bits = sign;
    } else {
      // Subnormal
      let e = -1;
      let m = frac;
      do {
        e++;
        m <<= 1;
      } while ((m & 0x0400) === 0);
      bits = sign | ((127 - 15 - e) << 23) | ((m & 0x03ff) << 13);
    }
  } else if (exp === 0x1f) {
    bits = sign | 0x7f800000 | (frac << 13);
  } else {
    bits = sign | ((exp + (127 - 15)) << 23) | (frac << 13);
  }
  const buf = new ArrayBuffer(4);
  new DataView(buf).setUint32(0, bits >>> 0, true);
  return new DataView(buf).getFloat32(0, true);
}

export function float32ToFloat16(val: number): number {
  const buf = new ArrayBuffer(4);
  const dv = new DataView(buf);
  dv.setFloat32(0, val, true);
  const x = dv.getUint32(0, true);

  const sign = (x >>> 16) & 0x8000;
  const exp = ((x >>> 23) & 0xff) - 127 + 15;
  const frac = x & 0x007fffff;

  if (((x >>> 23) & 0xff) === 0xff) {
    // Inf or NaN
    return sign | 0x7c00 | (frac ? Math.max(1, frac >>> 13) : 0);
  }
  if (exp <= 0) {
    if (exp < -10) return sign;
    const m = (frac | 0x00800000) >>> (14 - exp);
    return sign | m;
  }
  if (exp >= 0x1f) {
    return sign | 0x7c00;
  }
  // Round to nearest even
  const rounded = frac + 0x1000 + ((frac >>> 13) & 1);
  if (rounded & 0x00800000) {
    if (exp + 1 >= 0x1f) return sign | 0x7c00;
    return sign | ((exp + 1) << 10);
  }
  return sign | (exp << 10) | (rounded >>> 13);
}

export function bfloat16ToFloat32(bf: number): number {
  const buf = new ArrayBuffer(4);
  const dv = new DataView(buf);
  dv.setUint32(0, (bf & 0xffff) << 16, true);
  return dv.getFloat32(0, true);
}

export function float32ToBfloat16(val: number): number {
  const buf = new ArrayBuffer(4);
  const dv = new DataView(buf);
  dv.setFloat32(0, val, true);
  const u32 = dv.getUint32(0, true);
  if ((u32 & 0x7fffffff) > 0x7f800000) {
    return ((u32 | 0x00400000) >>> 16) & 0xffff;
  }
  const bias = 0x7fff + ((u32 >>> 16) & 1);
  return ((u32 + bias) >>> 16) & 0xffff;
}

function decodeToFloat32(raw: Uint8Array, dtype: string, count: number): Float32Array {
  const out = new Float32Array(count);
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  if (dtype === "F32") {
    for (let i = 0; i < count; i++) out[i] = dv.getFloat32(i * 4, true);
    return out;
  }
  if (dtype === "F16") {
    for (let i = 0; i < count; i++) out[i] = float16ToFloat32(dv.getUint16(i * 2, true));
    return out;
  }
  if (dtype === "BF16") {
    for (let i = 0; i < count; i++) out[i] = bfloat16ToFloat32(dv.getUint16(i * 2, true));
    return out;
  }
  throw new Error(`Unsupported float dtype: ${dtype}`);
}

export function encodeFromFloat32(data: Float32Array, dtype: string): Uint8Array {
  if (dtype === "F32") {
    const out = new Uint8Array(data.length * 4);
    const dv = new DataView(out.buffer);
    for (let i = 0; i < data.length; i++) dv.setFloat32(i * 4, data[i], true);
    return out;
  }
  if (dtype === "F16") {
    const out = new Uint8Array(data.length * 2);
    const dv = new DataView(out.buffer);
    for (let i = 0; i < data.length; i++) dv.setUint16(i * 2, float32ToFloat16(data[i]), true);
    return out;
  }
  if (dtype === "BF16") {
    const out = new Uint8Array(data.length * 2);
    const dv = new DataView(out.buffer);
    for (let i = 0; i < data.length; i++) dv.setUint16(i * 2, float32ToBfloat16(data[i]), true);
    return out;
  }
  throw new Error(`Cannot encode unsupported dtype: ${dtype}`);
}

export function parseSafetensors(buffer: ArrayBuffer): SafetensorsFile {
  if (buffer.byteLength > MAX_SAFETENSORS_BYTES) {
    throw new Error(
      `Safetensors file too large (${(buffer.byteLength / (1024 * 1024)).toFixed(1)} MB). Max supported size is 200 MB.`,
    );
  }
  if (buffer.byteLength < 8) {
    throw new Error("Invalid safetensors file: shorter than 8-byte header length.");
  }

  const dv = new DataView(buffer);
  const lo = dv.getUint32(0, true);
  const hi = dv.getUint32(4, true);
  const headerLen = hi * 4294967296 + lo;
  if (!Number.isSafeInteger(headerLen) || headerLen <= 0 || 8 + headerLen > buffer.byteLength) {
    throw new Error("Invalid safetensors header length.");
  }

  const headerBytes = new Uint8Array(buffer, 8, headerLen);
  let headerObj: Record<string, unknown>;
  try {
    headerObj = JSON.parse(new TextDecoder().decode(headerBytes)) as Record<string, unknown>;
  } catch {
    throw new Error("Invalid safetensors JSON header.");
  }
  if (!headerObj || typeof headerObj !== "object" || Array.isArray(headerObj)) {
    throw new Error("Safetensors header must be a JSON object.");
  }

  const payloadOffset = 8 + headerLen;
  const payloadLen = buffer.byteLength - payloadOffset;

  const metadata: Record<string, string> = {};
  if (headerObj.__metadata__ && typeof headerObj.__metadata__ === "object") {
    for (const [k, v] of Object.entries(headerObj.__metadata__ as Record<string, unknown>)) {
      metadata[k] = String(v);
    }
  }

  const headerOrder: string[] = [];
  const tensors: Record<string, SafetensorEntry> = {};
  const spans: Array<{ name: string; start: number; end: number }> = [];

  for (const [name, rawInfo] of Object.entries(headerObj)) {
    if (name === "__metadata__") continue;
    headerOrder.push(name);

    const info = rawInfo as { dtype?: unknown; shape?: unknown; data_offsets?: unknown };
    if (!info || typeof info.dtype !== "string" || !Array.isArray(info.shape) || !Array.isArray(info.data_offsets)) {
      throw new Error(`Malformed tensor header entry for "${name}".`);
    }
    const dtype = info.dtype;
    const shape = info.shape.map((d) => Number(d));
    if (shape.some((d) => !Number.isInteger(d) || d < 0)) {
      throw new Error(`Invalid shape for tensor "${name}".`);
    }
    const start = Number(info.data_offsets[0]);
    const end = Number(info.data_offsets[1]);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > payloadLen) {
      throw new Error(`Out-of-bounds data_offsets [${start}, ${end}] for tensor "${name}".`);
    }
    spans.push({ name, start, end });

    const count = shape.reduce((acc, d) => acc * d, 1);
    const elemBytes = DTYPE_BYTES[dtype];
    if (elemBytes !== undefined && end - start !== count * elemBytes) {
      throw new Error(
        `Byte length mismatch for "${name}": expected ${count * elemBytes}, got ${end - start}.`,
      );
    }

    const rawBytes = new Uint8Array(buffer, payloadOffset + start, end - start).slice();
    const supported = SUPPORTED_FLOAT_DTYPES.has(dtype);
    const data = supported ? decodeToFloat32(rawBytes, dtype, count) : undefined;

    tensors[name] = {
      name,
      dtype,
      shape,
      supported,
      data,
      rawBytes,
    };
  }

  spans.sort((a, b) => a.start - b.start || a.end - b.end);
  for (let i = 1; i < spans.length; i++) {
    if (spans[i].start < spans[i - 1].end) {
      throw new Error(
        `Overlapping data_offsets between "${spans[i - 1].name}" and "${spans[i].name}".`,
      );
    }
  }

  return { headerOrder, metadata, tensors };
}

export function setTensorFloat32(file: SafetensorsFile, name: string, values: Float32Array): void {
  const entry = file.tensors[name];
  if (!entry) throw new Error(`Tensor "${name}" not found.`);
  if (!entry.supported) throw new Error(`Tensor "${name}" has unsupported dtype ${entry.dtype}.`);
  const copy = new Float32Array(values);
  entry.data = copy;
  entry.rawBytes = encodeFromFloat32(copy, entry.dtype);
}

export function serializeSafetensors(file: SafetensorsFile): ArrayBuffer {
  const header: Record<string, unknown> = {};
  if (Object.keys(file.metadata).length > 0) {
    header.__metadata__ = { ...file.metadata };
  }

  const chunks: Uint8Array[] = [];
  let offset = 0;
  for (const name of file.headerOrder) {
    const entry = file.tensors[name];
    if (!entry) continue;
    const raw = entry.rawBytes;
    const end = offset + raw.byteLength;
    header[name] = {
      dtype: entry.dtype,
      shape: entry.shape,
      data_offsets: [offset, end],
    };
    chunks.push(raw);
    offset = end;
  }

  let headerStr = JSON.stringify(header);
  const enc = new TextEncoder();
  let headerBytes = enc.encode(headerStr);
  const pad = (8 - (headerBytes.byteLength % 8)) % 8;
  if (pad > 0) {
    headerStr += " ".repeat(pad);
    headerBytes = enc.encode(headerStr);
  }

  const totalLen = 8 + headerBytes.byteLength + offset;
  const out = new ArrayBuffer(totalLen);
  const dv = new DataView(out);
  dv.setUint32(0, headerBytes.byteLength >>> 0, true);
  dv.setUint32(4, Math.floor(headerBytes.byteLength / 4294967296), true);

  const outBytes = new Uint8Array(out);
  outBytes.set(headerBytes, 8);
  let pos = 8 + headerBytes.byteLength;
  for (const chunk of chunks) {
    outBytes.set(chunk, pos);
    pos += chunk.byteLength;
  }
  return out;
}

export function summarize(file: SafetensorsFile): TensorSummary[] {
  return file.headerOrder.map((name) => {
    const entry = file.tensors[name];
    const params = entry.shape.reduce((a, b) => a * b, 1);
    if (!entry.supported || !entry.data || entry.data.length === 0) {
      return {
        name,
        dtype: entry.dtype,
        shape: entry.shape,
        params,
        supported: entry.supported,
        min: null,
        max: null,
        mean: null,
        std: null,
      };
    }

    const arr = entry.data;
    let min = Infinity;
    let max = -Infinity;
    let sum = 0;
    for (let i = 0; i < arr.length; i++) {
      const v = arr[i];
      if (v < min) min = v;
      if (v > max) max = v;
      sum += v;
    }
    const mean = sum / arr.length;
    let varSum = 0;
    for (let i = 0; i < arr.length; i++) {
      const d = arr[i] - mean;
      varSum += d * d;
    }
    const std = Math.sqrt(varSum / arr.length);

    return {
      name,
      dtype: entry.dtype,
      shape: entry.shape,
      params,
      supported: true,
      min,
      max,
      mean,
      std,
    };
  });
}
