/**
 * TypeScript port of ml/fingerprint/fingerprint.py (bit-for-bit parity).
 * Uses WebCrypto (globalThis.crypto.subtle) for HKDF-SHA256, HMAC-SHA256, and SHA-256.
 */

import {
  parseSafetensors,
  serializeSafetensors,
  setTensorFloat32,
  type SafetensorsFile,
} from "./safetensors.ts";

export const MODEL_PAYLOAD_BITS = 64;
export const MODEL_REPETITION = 3;
export const MODEL_TOTAL_PROJECTIONS = MODEL_PAYLOAD_BITS * MODEL_REPETITION;
export const MODEL_SPARSE_K = 1024;
export const MODEL_DEFAULT_MARGIN = 0.06;
/**
 * Margins are compared with this slack so an exactly-met constraint counts as
 * met. Without it a bare `<` fails once float error creeps in and the loop
 * spins to maxIters taking zero-size steps. Matches MARGIN_TOL in
 * ml/fingerprint/fingerprint.py.
 */
export const MODEL_MARGIN_TOL = 1e-9;

/** Phases of embedFingerprint(), reported as each one finishes. */
export type ModelEmbedPhase =
  | "tensors"
  | "keys"
  | "payload"
  | "projections"
  | "solve"
  | "write";

const HKDF_SALT = new TextEncoder().encode("HelixSign-ModelFP-v1");

function utf8(s: string): Uint8Array<ArrayBuffer> {
  const src = new TextEncoder().encode(s);
  const out = new Uint8Array(new ArrayBuffer(src.byteLength));
  out.set(src);
  return out;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.byteLength;
  }
  return out;
}

function u32be(n: number): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setUint32(0, n >>> 0, false);
  return new Uint8Array(buf);
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function bytesToBits(data: Uint8Array): (0 | 1)[] {
  const bits: (0 | 1)[] = [];
  for (let i = 0; i < data.byteLength; i++) {
    const byte = data[i];
    for (let shift = 7; shift >= 0; shift--) {
      bits.push(((byte >> shift) & 1) as 0 | 1);
    }
  }
  return bits;
}

function bitsToBytes(bits: (0 | 1)[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(Math.floor(bits.length / 8)));
  for (let i = 0; i < out.length; i++) {
    let v = 0;
    for (let b = 0; b < 8; b++) {
      v = (v << 1) | (bits[i * 8 + b] & 1);
    }
    out[i] = v;
  }
  return out;
}

async function webSha256(msg: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", msg);
  return new Uint8Array(digest);
}

async function webHmac(keyBytes: Uint8Array<ArrayBuffer>, msg: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await globalThis.crypto.subtle.sign("HMAC", key, msg);
  return new Uint8Array(sig);
}

export async function deriveModelSubkeys(secret: string): Promise<{
  projKey: Uint8Array<ArrayBuffer>;
  macKey: Uint8Array<ArrayBuffer>;
}> {
  const saltCopy = new Uint8Array(new ArrayBuffer(HKDF_SALT.byteLength));
  saltCopy.set(HKDF_SALT);
  const prk = await webHmac(saltCopy, utf8(secret));
  const projKey = await webHmac(prk, concatBytes(utf8("projection"), new Uint8Array([1])));
  const macKey = await webHmac(prk, concatBytes(utf8("mac"), new Uint8Array([1])));
  return { projKey, macKey };
}

class CounterPrng {
  private readonly seed32: Uint8Array<ArrayBuffer>;
  private counter = 0;
  private pool: number[] = [];
  private pos = 0;

  constructor(seed32: Uint8Array<ArrayBuffer>) {
    this.seed32 = seed32;
  }

  async nextU32(): Promise<number> {
    if (this.pos >= this.pool.length) {
      const block = await webSha256(concatBytes(this.seed32, u32be(this.counter)));
      this.counter++;
      const dv = new DataView(block.buffer, block.byteOffset, block.byteLength);
      this.pool = [];
      for (let i = 0; i < 8; i++) {
        this.pool.push(dv.getUint32(i * 4, false));
      }
      this.pos = 0;
    }
    return this.pool[this.pos++];
  }
}

export function select2dTensorNames(file: SafetensorsFile): string[] {
  return Object.keys(file.tensors)
    .filter((name) => {
      const t = file.tensors[name];
      return t && t.supported && t.shape.length === 2;
    })
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export async function buildProjectionVector(
  projKey: Uint8Array<ArrayBuffer>,
  projIndex: number,
  n: number,
  k: number = MODEL_SPARSE_K,
): Promise<{ indices: Int32Array; values: Float32Array }> {
  const kEff = Math.min(n, k);
  const seedJ = await webHmac(projKey, u32be(projIndex));
  const prng = new CounterPrng(seedJ);
  const used = new Set<number>();
  const indices = new Int32Array(kEff);
  const values = new Float32Array(kEff);
  const scale = Math.fround(1 / Math.sqrt(kEff));

  let filled = 0;
  while (filled < kEff) {
    const idx = (await prng.nextU32()) % n;
    if (used.has(idx)) continue;
    used.add(idx);
    const sgn = await prng.nextU32();
    indices[filled] = idx;
    values[filled] = (sgn & 1) === 0 ? scale : -scale;
    filled++;
  }
  return { indices, values };
}

export interface PerTensorDelta {
  maxAbsDelta: number;
  relL2: number;
  changedWeights: number;
}

export interface EmbedFingerprintResult {
  file: SafetensorsFile;
  payloadHex: string;
  payloadBits: (0 | 1)[];
  stats: {
    changedWeights: number;
    maxAbsDelta: number;
    relL2: number;
    tensorsTouched: string[];
    perTensorDelta: Record<string, PerTensorDelta>;
    iterations: number;
    weightCount: number;
  };
}

export interface ExtractFingerprintResult {
  bits: (0 | 1)[];
  payloadHex: string;
  margins: number[];
  ber: number;
  macValid: boolean;
  ownerId: string;
  ownerMatches: boolean;
  verdict: "VERIFIED" | "TAMPERED" | "NOT_FOUND";
  meanAbsMargin: number;
}

export async function embedFingerprint(
  inputFile: SafetensorsFile,
  options: {
    owner: string;
    secret: string;
    margin?: number;
    maxIters?: number;
    /** Called after each phase completes, with the figure that phase produced. */
    onPhase?: (phase: ModelEmbedPhase, detail: string) => void | Promise<void>;
  },
): Promise<EmbedFingerprintResult> {
  const margin = options.margin ?? MODEL_DEFAULT_MARGIN;
  const maxIters = options.maxIters ?? 60;
  const file = parseSafetensors(serializeSafetensors(inputFile));

  const names = select2dTensorNames(file);
  if (names.length === 0) {
    throw new Error("No supported 2-D float weight matrices found in safetensors file.");
  }

  let totalN = 0;
  for (const name of names) {
    totalN += file.tensors[name].data!.length;
  }

  const wOrig = new Float64Array(totalN);
  await options.onPhase?.("tensors", `${names.length} tensors, ${totalN} weights`);
  let off = 0;
  for (const name of names) {
    const arr = file.tensors[name].data!;
    for (let i = 0; i < arr.length; i++) wOrig[off + i] = arr[i];
    off += arr.length;
  }

  const { projKey, macKey } = await deriveModelSubkeys(options.secret);
  await options.onPhase?.("keys", "2 subkeys");
  const ownerId = (await webSha256(utf8(options.owner))).subarray(0, 4);
  const macTag = (await webHmac(macKey, ownerId)).subarray(0, 4);
  const payload = concatBytes(ownerId, macTag);
  const payloadBits = bytesToBits(payload);
  await options.onPhase?.("payload", `${payloadBits.length} bits`);

  const projections = await Promise.all(
    Array.from({ length: MODEL_TOTAL_PROJECTIONS }, (_, j) => buildProjectionVector(projKey, j, totalN)),
  );
  const targets = Array.from({ length: MODEL_TOTAL_PROJECTIONS }, (_, j) =>
    payloadBits[Math.floor(j / MODEL_REPETITION)] === 1 ? 1.0 : -1.0,
  );
  await options.onPhase?.("projections", `${MODEL_TOTAL_PROJECTIONS} x k=${MODEL_SPARSE_K}`);

  const w = new Float64Array(wOrig);
  let iterations = 0;
  for (let it = 1; it <= maxIters; it++) {
    iterations = it;
    let violations = 0;
    for (let j = 0; j < MODEL_TOTAL_PROJECTIONS; j++) {
      const { indices, values } = projections[j];
      const bJ = targets[j];
      let proj = 0;
      for (let m = 0; m < indices.length; m++) {
        proj += w[indices[m]] * values[m];
      }
      if (bJ * proj < margin - MODEL_MARGIN_TOL) {
        violations++;
        const step = bJ * margin - proj;
        for (let m = 0; m < indices.length; m++) {
          w[indices[m]] += step * values[m];
        }
      }
    }
    if (violations === 0) break;
  }
  await options.onPhase?.("solve", `${iterations} iteration${iterations === 1 ? "" : "s"}`);

  let changedWeights = 0;
  let maxAbsDelta = 0;
  let sumDiffSq = 0;
  let sumOrigSq = 0;
  const perTensorDelta: Record<string, PerTensorDelta> = {};

  off = 0;
  for (const name of names) {
    const origArr = file.tensors[name].data!;
    const len = origArr.length;
    const updatedArr = new Float32Array(len);

    let tMaxAbs = 0;
    let tDiffSq = 0;
    let tOrigSq = 0;
    let tChanged = 0;

    for (let i = 0; i < len; i++) {
      const vNew = Math.fround(w[off + i]);
      const vOld = origArr[i];
      updatedArr[i] = vNew;
      const d = Math.abs(vNew - vOld);
      if (d > 0) {
        changedWeights++;
        tChanged++;
      }
      if (d > maxAbsDelta) maxAbsDelta = d;
      if (d > tMaxAbs) tMaxAbs = d;
      sumDiffSq += d * d;
      sumOrigSq += vOld * vOld;
      tDiffSq += d * d;
      tOrigSq += vOld * vOld;
    }

    setTensorFloat32(file, name, updatedArr);
    perTensorDelta[name] = {
      maxAbsDelta: tMaxAbs,
      relL2: tOrigSq > 0 ? Math.sqrt(tDiffSq) / Math.sqrt(tOrigSq) : 0,
      changedWeights: tChanged,
    };
    off += len;
  }

  const relL2 = sumOrigSq > 0 ? Math.sqrt(sumDiffSq) / Math.sqrt(sumOrigSq) : 0;
  await options.onPhase?.("write", `relative L2 ${(relL2 * 100).toFixed(2)}%`);

  return {
    file,
    payloadHex: toHex(payload),
    payloadBits,
    stats: {
      changedWeights,
      maxAbsDelta,
      relL2,
      tensorsTouched: names,
      perTensorDelta,
      iterations,
      weightCount: totalN,
    },
  };
}

export async function extractFingerprint(
  file: SafetensorsFile,
  options: {
    secret: string;
    expectedOwner?: string;
    precomputedProjections?: Array<{ indices: Int32Array; values: Float32Array }>;
  },
): Promise<ExtractFingerprintResult> {
  const names = select2dTensorNames(file);
  if (names.length === 0) {
    return {
      bits: new Array<0 | 1>(MODEL_PAYLOAD_BITS).fill(0),
      payloadHex: "0000000000000000",
      margins: new Array<number>(MODEL_PAYLOAD_BITS).fill(0),
      ber: 1,
      macValid: false,
      ownerId: "00000000",
      ownerMatches: false,
      verdict: "NOT_FOUND",
      meanAbsMargin: 0,
    };
  }

  let totalN = 0;
  for (const name of names) totalN += file.tensors[name].data!.length;
  const w = new Float64Array(totalN);
  let off = 0;
  for (const name of names) {
    const arr = file.tensors[name].data!;
    for (let i = 0; i < arr.length; i++) w[off + i] = arr[i];
    off += arr.length;
  }

  const { projKey, macKey } = await deriveModelSubkeys(options.secret);
  const rawProjs = new Float64Array(MODEL_TOTAL_PROJECTIONS);

  for (let j = 0; j < MODEL_TOTAL_PROJECTIONS; j++) {
    const { indices, values } = options.precomputedProjections
      ? options.precomputedProjections[j]
      : await buildProjectionVector(projKey, j, totalN);
    let proj = 0;
    for (let m = 0; m < indices.length; m++) {
      proj += w[indices[m]] * values[m];
    }
    rawProjs[j] = proj;
  }

  const bits: (0 | 1)[] = [];
  const margins: number[] = [];
  let disagreements = 0;

  for (let b = 0; b < MODEL_PAYLOAD_BITS; b++) {
    let votesOne = 0;
    const base = b * MODEL_REPETITION;
    for (let r = 0; r < MODEL_REPETITION; r++) {
      if (rawProjs[base + r] >= 0) votesOne++;
    }
    const bit: 0 | 1 = votesOne > MODEL_REPETITION / 2 ? 1 : 0;
    bits.push(bit);
    const sgn = bit === 1 ? 1 : -1;
    let sumM = 0;
    for (let r = 0; r < MODEL_REPETITION; r++) {
      const p = rawProjs[base + r];
      sumM += sgn * p;
      if ((p >= 0 ? 1 : 0) !== bit) disagreements++;
    }
    margins.push(sumM / MODEL_REPETITION);
  }

  const payload = bitsToBytes(bits);
  const ownerIdBytes = payload.subarray(0, 4);
  const macTag = payload.subarray(4, 8);
  const expectedMac = (await webHmac(macKey, ownerIdBytes)).subarray(0, 4);

  let macValid = true;
  for (let i = 0; i < 4; i++) {
    if (macTag[i] !== expectedMac[i]) macValid = false;
  }

  let ownerMatches = true;
  if (options.expectedOwner !== undefined) {
    const expId = (await webSha256(utf8(options.expectedOwner))).subarray(0, 4);
    for (let i = 0; i < 4; i++) {
      if (ownerIdBytes[i] !== expId[i]) ownerMatches = false;
    }
  }

  const ber = disagreements / MODEL_TOTAL_PROJECTIONS;
  const meanAbsMargin = margins.reduce((acc, m) => acc + Math.abs(m), 0) / margins.length;

  let verdict: "VERIFIED" | "TAMPERED" | "NOT_FOUND";
  if (macValid && ownerMatches) {
    verdict = "VERIFIED";
  } else if (macValid && !ownerMatches) {
    verdict = "TAMPERED";
  } else if (ber < 0.15 && meanAbsMargin > 0.05) {
    verdict = "TAMPERED";
  } else {
    verdict = "NOT_FOUND";
  }

  return {
    bits,
    payloadHex: toHex(payload),
    margins,
    ber,
    macValid,
    ownerId: toHex(ownerIdBytes),
    ownerMatches,
    verdict,
    meanAbsMargin,
  };
}
