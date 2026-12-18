/**
 * Keyed Quantization Index Modulation (QIM) coordinate watermarking for protein
 * structures (PDB/mmCIF) and 3D meshes (OBJ/STL).
 *
 * ECC choice: The 96-bit payload (32-bit owner ID + 32-bit unix-minutes timestamp
 * + 32-bit truncated HMAC-SHA256) is 12 bytes, whereas wobbleStamp.ts provides
 * fixed RS(16,8) over 8-byte data blocks (16 bytes = 128 bits, or 256 bits for
 * two blocks—too large for 327-atom structures like 1CRN at R >= 3). We therefore
 * protect the 96-bit payload with an R-fold repetition code (R = max(3, floor(N / 96)))
 * decoded by majority vote, while reusing bytesToBits/bitsToBytes from wobbleStamp.ts
 * and WebCrypto (globalThis.crypto.subtle) for SHA-256, HKDF, and HMAC-SHA256.
 */

import { bitsToBytes, bytesToBits } from "./wobbleStamp.ts";
import { atomKey, type Mesh, type Structure } from "./structureFormats.ts";

export const MESH_PAYLOAD_BITS = 96;
export const DEFAULT_QIM_DELTA = 0.006;

/**
 * Writing a PDB rounds each coordinate to 3 decimals, so each carries up to
 * 0.0005 A of error. The decoder reads a projection onto a unit direction, so
 * those three errors combine as |e . u| <= 0.0005 * (|ux|+|uy|+|uz|), which for
 * a unit vector reaches 0.0005 * sqrt(3). A bit flips once that exceeds the
 * delta/4 decision boundary, so the bound is sqrt(3) times larger than the
 * per-coordinate error. Measured worst case over 40k random directions: 0.00083.
 */
export const MAX_PROJECTION_ROUNDING_ERROR = 0.0005 * Math.sqrt(3);
export const MIN_QIM_DELTA = 4 * MAX_PROJECTION_ROUNDING_ERROR;

export function assertDeltaSafe(delta: number): void {
  if (!(delta / 4 > MAX_PROJECTION_ROUNDING_ERROR)) {
    throw new Error(
      `QIM step delta (${delta}) is too small for 3-decimal coordinate rounding: ` +
        `delta/4 must exceed ${MAX_PROJECTION_ROUNDING_ERROR.toFixed(6)} A ` +
        `(0.0005 * sqrt(3)), so delta must exceed ${MIN_QIM_DELTA.toFixed(6)} A.`,
    );
  }
}

const HKDF_SALT = new TextEncoder().encode("HelixSign-Mesh-v1");

/**
 * Points in embed() where a real phase of work has just finished. The UI awaits
 * the callback, which also yields a frame so progress can paint.
 */
export type EmbedPhase =
  | "keys"
  | "eligible"
  | "fingerprint"
  | "payload"
  | "carriers"
  | "displace";

export interface EmbedOptions {
  owner: string;
  secret: string;
  delta?: number;
  timestampMin?: number;
  repetition?: number;
  excludeHydrogens?: boolean;
  excludeWaters?: boolean;
  /** Called after each phase completes, with the figure that phase produced. */
  onPhase?: (phase: EmbedPhase, detail: string) => void | Promise<void>;
}

export interface CarrierRecord {
  index: number;
  key: string;
  bitIndex: number;
  bit: 0 | 1;
  direction: [number, number, number];
  dither: number;
  displacement: number;
}

export interface EmbedStats {
  maxDisplacement: number;
  rmsd: number;
  carrierCount: number;
  repetition: number;
}

export interface EmbedResult<T extends Structure | Mesh> {
  stamped: T;
  payload: Uint8Array;
  carriers: CarrierRecord[];
  stats: EmbedStats;
}

function isStructure(input: Structure | Mesh): input is Structure {
  return "atoms" in input;
}

function utf8(s: string): Uint8Array<ArrayBuffer> {
  const src = new TextEncoder().encode(s);
  const out = new Uint8Array(new ArrayBuffer(src.byteLength));
  out.set(src);
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const out = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  out.set(bytes);
  return out.buffer;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = parts.reduce((sum, p) => sum + p.byteLength, 0);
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

function round3(n: number): number {
  const r = Math.round(n * 1000) / 1000;
  return Object.is(r, -0) ? 0 : r;
}

async function webSha256(data: Uint8Array): Promise<Uint8Array> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", toArrayBuffer(data));
  return new Uint8Array(digest);
}

async function importHmacKey(rawKey: Uint8Array): Promise<CryptoKey> {
  return globalThis.crypto.subtle.importKey(
    "raw",
    toArrayBuffer(rawKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

async function webHmac(key: CryptoKey, data: Uint8Array): Promise<Uint8Array> {
  const sig = await globalThis.crypto.subtle.sign("HMAC", key, toArrayBuffer(data));
  return new Uint8Array(sig);
}

async function deriveSubkeys(secret: string) {
  const baseKey = await globalThis.crypto.subtle.importKey(
    "raw",
    utf8(secret),
    "HKDF",
    false,
    ["deriveBits"],
  );
  const derive = async (info: string) => {
    const bits = await globalThis.crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt: HKDF_SALT, info: utf8(info) },
      baseKey,
      256,
    );
    return new Uint8Array(bits);
  };
  const [selRaw, dirRaw, macRaw] = await Promise.all([
    derive("carrier-selection"),
    derive("qim-direction"),
    derive("payload-mac"),
  ]);
  const [selectionKey, directionKey, macKey] = await Promise.all([
    importHmacKey(selRaw),
    importHmacKey(dirRaw),
    importHmacKey(macRaw),
  ]);
  return { selectionKey, directionKey, macKey };
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function directionAndDither(digest: Uint8Array, delta: number): {
  direction: [number, number, number];
  dither: number;
} {
  const view = new DataView(digest.buffer, digest.byteOffset, digest.byteLength);
  // Map 3 signed 32-bit ints to [-1, 1] and normalize
  let ux = view.getInt32(0, false) / 2147483648;
  let uy = view.getInt32(4, false) / 2147483648;
  let uz = view.getInt32(8, false) / 2147483648;
  const norm = Math.hypot(ux, uy, uz);
  if (norm < 1e-9) {
    ux = 1;
    uy = 0;
    uz = 0;
  } else {
    ux /= norm;
    uy /= norm;
    uz /= norm;
  }
  const dither = (view.getUint32(12, false) / 4294967296) * delta;
  return { direction: [ux, uy, uz], dither };
}

export function qimEmbedCoord(
  x: number,
  y: number,
  z: number,
  direction: readonly [number, number, number],
  dither: number,
  delta: number,
  bit: 0 | 1,
): [number, number, number] {
  const [ux, uy, uz] = direction;
  const proj = x * ux + y * uy + z * uz;
  const offset = bit * (delta / 2) + dither;
  const q = Math.round((proj - offset) / delta) * delta + offset;
  const shift = q - proj;
  return [x + shift * ux, y + shift * uy, z + shift * uz];
}

export function qimExtractBit(
  x: number,
  y: number,
  z: number,
  direction: readonly [number, number, number],
  dither: number,
  delta: number,
): 0 | 1 {
  const proj = x * direction[0] + y * direction[1] + z * direction[2];
  const d0 = Math.abs(proj - (Math.round((proj - dither) / delta) * delta + dither));
  const off1 = dither + delta / 2;
  const d1 = Math.abs(proj - (Math.round((proj - off1) / delta) * delta + off1));
  return d1 < d0 ? 1 : 0;
}

export async function embed<T extends Structure | Mesh>(
  input: T,
  options: EmbedOptions,
): Promise<EmbedResult<T>> {
  const delta = options.delta ?? DEFAULT_QIM_DELTA;
  assertDeltaSafe(delta);

  const { selectionKey, directionKey, macKey } = await deriveSubkeys(options.secret);
  await options.onPhase?.("keys", "3 subkeys");

  const excludeH = options.excludeHydrogens ?? true;
  const excludeW = options.excludeWaters ?? true;

  // Collect eligible carriers (by default never move H or HOH waters in protein structures)
  const eligible: { index: number; key: string }[] = [];
  if (isStructure(input)) {
    for (let i = 0; i < input.atoms.length; i++) {
      const a = input.atoms[i];
      if (excludeH && a.element.trim().toUpperCase() === "H") continue;
      if (excludeW && a.resName.trim().toUpperCase() === "HOH") continue;
      eligible.push({ index: i, key: atomKey(a) });
    }
  } else {
    const nVerts = Math.floor(input.vertices.length / 3);
    for (let i = 0; i < nVerts; i++) {
      eligible.push({ index: i, key: String(i) });
    }
  }

  const repetition =
    options.repetition && options.repetition >= 1
      ? Math.floor(options.repetition)
      : Math.max(3, Math.floor(eligible.length / MESH_PAYLOAD_BITS));
  const carrierCount = MESH_PAYLOAD_BITS * repetition;
  await options.onPhase?.("eligible", `${eligible.length} eligible`);
  if (eligible.length < carrierCount) {
    throw new Error(
      `Insufficient eligible carriers (${eligible.length}) for ${MESH_PAYLOAD_BITS} bits at R=${repetition} (need ${carrierCount}).`,
    );
  }

  // Structure fingerprint = SHA-256 of sorted carrier keys
  const sortedKeys = eligible.map((e) => e.key).sort();
  const fingerprint = await webSha256(utf8(sortedKeys.join("\n")));
  await options.onPhase?.("fingerprint", `0x${bytesToHex(fingerprint.subarray(0, 4))}`);

  // 96-bit payload: [ownerId:32][timestampMin:32][macTag:32]
  const ownerHash = await webSha256(utf8(options.owner));
  const ownerId = ownerHash.subarray(0, 4);
  const tsMin = options.timestampMin ?? Math.floor(Date.now() / 60000);
  const tsBytes = u32be(tsMin);
  const macFull = await webHmac(macKey, concatBytes(ownerId, tsBytes, fingerprint));
  const macTag = macFull.subarray(0, 4);
  const payload = concatBytes(ownerId, tsBytes, macTag);
  const payloadBits = bytesToBits(payload); // length 96
  await options.onPhase?.("payload", `${payloadBits.length} bits`);

  // Keyed carrier ranking by HMAC(selectionKey, key)
  const ranked = await Promise.all(
    eligible.map(async (item) => {
      const tag = await webHmac(selectionKey, utf8(item.key));
      return { ...item, rankHex: bytesToHex(tag.subarray(0, 16)) };
    }),
  );
  ranked.sort((a, b) => (a.rankHex < b.rankHex ? -1 : a.rankHex > b.rankHex ? 1 : a.key < b.key ? -1 : 1));
  const chosen = ranked.slice(0, carrierCount);
  await options.onPhase?.("carriers", `${chosen.length} carriers, R=${repetition}`);

  // Clone input structure or mesh
  let stamped: Structure | Mesh;
  if (isStructure(input)) {
    stamped = {
      ...input,
      atoms: input.atoms.map((a) => ({ ...a })),
      entries: input.entries.map((e) => ({ ...e })),
    };
  } else {
    stamped = {
      ...input,
      vertices: new Float64Array(input.vertices),
      faces: new Uint32Array(input.faces),
      normals: input.normals ? new Float64Array(input.normals) : undefined,
    };
  }

  const carriers: CarrierRecord[] = [];
  let maxDisplacement = 0;
  let sumSqDist = 0;

  for (let c = 0; c < chosen.length; c++) {
    const item = chosen[c];
    const bitIndex = Math.floor(c / repetition);
    const bit = (payloadBits[bitIndex] ? 1 : 0) as 0 | 1;
    const dirDigest = await webHmac(directionKey, utf8(item.key));
    const { direction, dither } = directionAndDither(dirDigest, delta);

    let ox: number;
    let oy: number;
    let oz: number;
    let nx: number;
    let ny: number;
    let nz: number;

    if (isStructure(stamped)) {
      const atom = stamped.atoms[item.index];
      ox = atom.x;
      oy = atom.y;
      oz = atom.z;
      const [qx, qy, qz] = qimEmbedCoord(ox, oy, oz, direction, dither, delta, bit);
      nx = round3(qx);
      ny = round3(qy);
      nz = round3(qz);
      atom.x = nx;
      atom.y = ny;
      atom.z = nz;
    } else {
      const base = item.index * 3;
      ox = stamped.vertices[base];
      oy = stamped.vertices[base + 1];
      oz = stamped.vertices[base + 2];
      [nx, ny, nz] = qimEmbedCoord(ox, oy, oz, direction, dither, delta, bit);
      stamped.vertices[base] = nx;
      stamped.vertices[base + 1] = ny;
      stamped.vertices[base + 2] = nz;
    }

    const dist = Math.hypot(nx - ox, ny - oy, nz - oz);
    if (dist > maxDisplacement) maxDisplacement = dist;
    sumSqDist += dist * dist;

    carriers.push({
      index: item.index,
      key: item.key,
      bitIndex,
      bit,
      direction,
      dither,
      displacement: dist,
    });
  }

  const totalCount = isStructure(stamped) ? stamped.atoms.length : Math.floor(stamped.vertices.length / 3);
  const rmsd = totalCount > 0 ? Math.sqrt(sumSqDist / totalCount) : 0;
  await options.onPhase?.("displace", `max ${maxDisplacement.toFixed(4)} A`);

  return {
    stamped: stamped as T,
    payload,
    carriers,
    stats: {
      maxDisplacement,
      rmsd,
      carrierCount: chosen.length,
      repetition,
    },
  };
}

export type Point3 = [number, number, number];

export interface KabschResult {
  rotation: [Point3, Point3, Point3];
  centroidP: Point3;
  centroidQ: Point3;
  apply: (x: number, y: number, z: number) => Point3;
}

/**
 * Symmetric 3x3 Jacobi eigendecomposition: returns eigenvalues and eigenvectors (columns of V).
 */
function jacobiSymmetric3x3(mat: number[][]): { values: [number, number, number]; vectors: number[][] } {
  const A = [
    [mat[0][0], mat[0][1], mat[0][2]],
    [mat[1][0], mat[1][1], mat[1][2]],
    [mat[2][0], mat[2][1], mat[2][2]],
  ];
  const V = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];

  for (let iter = 0; iter < 50; iter++) {
    let p = 0;
    let q = 1;
    let maxVal = Math.abs(A[0][1]);
    if (Math.abs(A[0][2]) > maxVal) {
      p = 0;
      q = 2;
      maxVal = Math.abs(A[0][2]);
    }
    if (Math.abs(A[1][2]) > maxVal) {
      p = 1;
      q = 2;
      maxVal = Math.abs(A[1][2]);
    }
    if (maxVal < 1e-15) break;

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;

    for (let r = 0; r < 3; r++) {
      if (r !== p && r !== q) {
        const arp = A[r][p];
        const arq = A[r][q];
        A[r][p] = c * arp - s * arq;
        A[p][r] = A[r][p];
        A[r][q] = s * arp + c * arq;
        A[q][r] = A[r][q];
      }
      const vrp = V[r][p];
      const vrq = V[r][q];
      V[r][p] = c * vrp - s * vrq;
      V[r][q] = s * vrp + c * vrq;
    }
  }

  return { values: [A[0][0], A[1][1], A[2][2]], vectors: V };
}

function det3(m: number[][]): number {
  return (
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  );
}

/**
 * Kabsch algorithm: finds optimal proper rotation R (det = +1) and translation
 * mapping point set P onto reference point set Q to minimize RMSD.
 */
export function kabsch(P: Point3[], Q: Point3[]): KabschResult {
  const n = Math.min(P.length, Q.length);
  if (n < 3) {
    throw new Error("Kabsch alignment requires at least 3 matched points.");
  }

  let px = 0, py = 0, pz = 0;
  let qx = 0, qy = 0, qz = 0;
  for (let i = 0; i < n; i++) {
    px += P[i][0]; py += P[i][1]; pz += P[i][2];
    qx += Q[i][0]; qy += Q[i][1]; qz += Q[i][2];
  }
  const centroidP: Point3 = [px / n, py / n, pz / n];
  const centroidQ: Point3 = [qx / n, qy / n, qz / n];

  // Covariance H = X^T * Y (3x3)
  const H = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < n; i++) {
    const xi = [P[i][0] - centroidP[0], P[i][1] - centroidP[1], P[i][2] - centroidP[2]];
    const yi = [Q[i][0] - centroidQ[0], Q[i][1] - centroidQ[1], Q[i][2] - centroidQ[2]];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        H[r][c] += xi[r] * yi[c];
      }
    }
  }

  // H^T * H symmetric matrix -> Jacobi eigen-decomposition gives V and sigma^2
  const HtH = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      HtH[r][c] = H[0][r] * H[0][c] + H[1][r] * H[1][c] + H[2][r] * H[2][c];
    }
  }

  const { values, vectors: Vraw } = jacobiSymmetric3x3(HtH);
  // Sort eigenvalues descending
  const order = [0, 1, 2].sort((a, b) => values[b] - values[a]);
  const V = [
    [Vraw[0][order[0]], Vraw[0][order[1]], Vraw[0][order[2]]],
    [Vraw[1][order[0]], Vraw[1][order[1]], Vraw[1][order[2]]],
    [Vraw[2][order[0]], Vraw[2][order[1]], Vraw[2][order[2]]],
  ];
  const sigmas = order.map((idx) => Math.sqrt(Math.max(0, values[idx])));

  // U_k = (H * V_k) / sigma_k
  const U = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let k = 0; k < 2; k++) {
    if (sigmas[k] > 1e-12) {
      for (let r = 0; r < 3; r++) {
        U[r][k] = (H[r][0] * V[0][k] + H[r][1] * V[1][k] + H[r][2] * V[2][k]) / sigmas[k];
      }
    } else {
      U[k][k] = 1;
    }
  }
  // Complete 3rd column via cross product u0 x u1 (or H * v2 / sigma2)
  if (sigmas[2] > 1e-12) {
    for (let r = 0; r < 3; r++) {
      U[r][2] = (H[r][0] * V[0][2] + H[r][1] * V[1][2] + H[r][2] * V[2][2]) / sigmas[2];
    }
  } else {
    U[0][2] = U[1][0] * U[2][1] - U[2][0] * U[1][1];
    U[1][2] = U[2][0] * U[0][1] - U[0][0] * U[2][1];
    U[2][2] = U[0][0] * U[1][1] - U[1][0] * U[0][1];
  }

  // Compute R = V * U^T and fix reflection if det(R) < 0
  const mulVUt = (sign: number): [Point3, Point3, Point3] => {
    const out: [Point3, Point3, Point3] = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        out[r][c] = V[r][0] * U[c][0] + V[r][1] * U[c][1] + sign * V[r][2] * U[c][2];
      }
    }
    return out;
  };

  let rotation = mulVUt(1);
  if (det3(rotation) < 0) {
    rotation = mulVUt(-1);
  }

  const apply = (x: number, y: number, z: number): Point3 => {
    const dx = x - centroidP[0];
    const dy = y - centroidP[1];
    const dz = z - centroidP[2];
    return [
      rotation[0][0] * dx + rotation[0][1] * dy + rotation[0][2] * dz + centroidQ[0],
      rotation[1][0] * dx + rotation[1][1] * dy + rotation[1][2] * dz + centroidQ[1],
      rotation[2][0] * dx + rotation[2][1] * dy + rotation[2][2] * dz + centroidQ[2],
    ];
  };

  return { rotation, centroidP, centroidQ, apply };
}

export function rmsdAfterSuperposition(P: Point3[], Q: Point3[]): number {
  const n = Math.min(P.length, Q.length);
  if (n === 0) return 0;
  const k = kabsch(P, Q);
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const [ax, ay, az] = k.apply(P[i][0], P[i][1], P[i][2]);
    const dx = ax - Q[i][0];
    const dy = ay - Q[i][1];
    const dz = az - Q[i][2];
    sumSq += dx * dx + dy * dy + dz * dz;
  }
  return Math.sqrt(sumSq / n);
}

export interface ExtractOptions {
  secret: string;
  delta?: number;
  reference?: Structure | Mesh;
  expectedOwner?: string;
  repetition?: number;
  excludeHydrogens?: boolean;
  excludeWaters?: boolean;
}

export interface AlignmentDiagnostics {
  rotationAngleDeg: number;
  translation: Point3;
  rmsdAfterSuperposition: number;
}

export interface ExtractResult {
  bits: (0 | 1)[];
  bitConfidences: number[];
  bitErased: boolean[];
  payload: Uint8Array;
  macValid: boolean;
  ownerIdMatches: boolean;
  bitErrorRate: number;
  confidence: number;
  carriersFound: number;
  carriersExpected: number;
  foundCarrierKeys: string[];
  missingCarrierKeys: string[];
  mode: "blind" | "aligned";
  alignment?: AlignmentDiagnostics;
}

export type VerifyVerdict = "VERIFIED" | "NOT_FOUND" | "TAMPERED";

export interface VerifyResult extends ExtractResult {
  verdict: VerifyVerdict;
  reason: string;
}

function collectEligibleWithCoords(
  input: Structure | Mesh,
  excludeH = true,
  excludeW = true,
): {
  key: string;
  x: number;
  y: number;
  z: number;
}[] {
  const list: { key: string; x: number; y: number; z: number }[] = [];
  if (isStructure(input)) {
    for (let i = 0; i < input.atoms.length; i++) {
      const a = input.atoms[i];
      if (excludeH && a.element.trim().toUpperCase() === "H") continue;
      if (excludeW && a.resName.trim().toUpperCase() === "HOH") continue;
      list.push({ key: atomKey(a), x: a.x, y: a.y, z: a.z });
    }
  } else {
    const nVerts = Math.floor(input.vertices.length / 3);
    for (let i = 0; i < nVerts; i++) {
      const b = i * 3;
      list.push({ key: String(i), x: input.vertices[b], y: input.vertices[b + 1], z: input.vertices[b + 2] });
    }
  }
  return list;
}

export async function extract(
  suspect: Structure | Mesh,
  options: ExtractOptions,
): Promise<ExtractResult> {
  const delta = options.delta ?? DEFAULT_QIM_DELTA;
  const excludeH = options.excludeHydrogens ?? true;
  const excludeW = options.excludeWaters ?? true;
  const { selectionKey, directionKey, macKey } = await deriveSubkeys(options.secret);

  const suspectList = collectEligibleWithCoords(suspect, excludeH, excludeW);
  const suspectMap = new Map<string, Point3>();
  for (const item of suspectList) {
    suspectMap.set(item.key, [item.x, item.y, item.z]);
  }

  let mode: "blind" | "aligned" = "blind";
  let transform: ((x: number, y: number, z: number) => Point3) | null = null;
  let alignment: AlignmentDiagnostics | undefined;
  let carrierBasis = suspectList;

  if (options.reference) {
    mode = "aligned";
    const refList = collectEligibleWithCoords(options.reference, excludeH, excludeW);
    carrierBasis = refList;
    const matchedP: Point3[] = [];
    const matchedQ: Point3[] = [];
    for (const r of refList) {
      const sp = suspectMap.get(r.key);
      if (sp) {
        matchedP.push(sp);
        matchedQ.push([r.x, r.y, r.z]);
      }
    }
    if (matchedP.length >= 3) {
      const k = kabsch(matchedP, matchedQ);
      transform = k.apply;
      const tr = k.rotation[0][0] + k.rotation[1][1] + k.rotation[2][2];
      const cosAng = Math.max(-1, Math.min(1, (tr - 1) / 2));
      const rotationAngleDeg = (Math.acos(cosAng) * 180) / Math.PI;
      const [rx, ry, rz] = k.apply(0, 0, 0);
      alignment = {
        rotationAngleDeg,
        translation: [rx, ry, rz],
        rmsdAfterSuperposition: rmsdAfterSuperposition(matchedP, matchedQ),
      };
    }
  }

  const repetition =
    options.repetition && options.repetition >= 1
      ? Math.floor(options.repetition)
      : Math.max(3, Math.floor(carrierBasis.length / MESH_PAYLOAD_BITS));
  const carriersExpected = MESH_PAYLOAD_BITS * repetition;
  const sortedKeys = carrierBasis.map((e) => e.key).sort();
  const fingerprint = await webSha256(utf8(sortedKeys.join("\n")));

  const ranked = await Promise.all(
    carrierBasis.map(async (item) => {
      const tag = await webHmac(selectionKey, utf8(item.key));
      return { ...item, rankHex: bytesToHex(tag.subarray(0, 16)) };
    }),
  );
  ranked.sort((a, b) => (a.rankHex < b.rankHex ? -1 : a.rankHex > b.rankHex ? 1 : a.key < b.key ? -1 : 1));
  const chosen = ranked.slice(0, carriersExpected);

  const softSum = new Float64Array(MESH_PAYLOAD_BITS);
  const hardVotes: (0 | 1)[][] = Array.from({ length: MESH_PAYLOAD_BITS }, () => []);
  const bitMargins: number[][] = Array.from({ length: MESH_PAYLOAD_BITS }, () => []);
  const foundCarrierKeys: string[] = [];
  const missingCarrierKeys: string[] = [];
  let carriersFound = 0;
  let marginSum = 0;

  for (let c = 0; c < chosen.length; c++) {
    const item = chosen[c];
    const rawPt = suspectMap.get(item.key);
    if (!rawPt) {
      missingCarrierKeys.push(item.key);
      continue; // missing atom/vertex -> erasure
    }

    foundCarrierKeys.push(item.key);
    carriersFound++;
    const [px, py, pz] = transform ? transform(rawPt[0], rawPt[1], rawPt[2]) : rawPt;
    const bitIndex = Math.floor(c / repetition);
    const dirDigest = await webHmac(directionKey, utf8(item.key));
    const { direction, dither } = directionAndDither(dirDigest, delta);

    const proj = px * direction[0] + py * direction[1] + pz * direction[2];
    const d0 = Math.abs(proj - (Math.round((proj - dither) / delta) * delta + dither));
    const off1 = dither + delta / 2;
    const d1 = Math.abs(proj - (Math.round((proj - off1) / delta) * delta + off1));

    const soft = d0 - d1; // >0 favors 1, <0 favors 0
    softSum[bitIndex] += soft;
    hardVotes[bitIndex].push(d1 < d0 ? 1 : 0);
    const normMargin = Math.min(1, Math.abs(soft) / (delta / 2));
    bitMargins[bitIndex].push(normMargin);
    marginSum += normMargin;
  }

  const bits: (0 | 1)[] = [];
  const bitConfidences: number[] = [];
  const bitErased: boolean[] = [];
  let disagreements = 0;
  for (let b = 0; b < MESH_PAYLOAD_BITS; b++) {
    const bit: 0 | 1 = softSum[b] > 0 ? 1 : 0;
    bits.push(bit);
    const votes = hardVotes[b];
    if (votes.length === 0) {
      bitErased.push(true);
      bitConfidences.push(0);
    } else {
      bitErased.push(false);
      const meanM = bitMargins[b].reduce((s, v) => s + v, 0) / votes.length;
      bitConfidences.push(Math.max(0, Math.min(1, meanM)));
    }
    for (const v of votes) {
      if (v !== bit) disagreements++;
    }
  }

  const payload = bitsToBytes(bits);
  const ownerId = payload.subarray(0, 4);
  const tsBytes = payload.subarray(4, 8);
  const macTag = payload.subarray(8, 12);

  const expectedMac = (await webHmac(macKey, concatBytes(ownerId, tsBytes, fingerprint))).subarray(0, 4);
  const macValid =
    carriersFound > 0 &&
    macTag[0] === expectedMac[0] &&
    macTag[1] === expectedMac[1] &&
    macTag[2] === expectedMac[2] &&
    macTag[3] === expectedMac[3];

  let ownerIdMatches = false;
  if (options.expectedOwner !== undefined) {
    const expOwnerId = (await webSha256(utf8(options.expectedOwner))).subarray(0, 4);
    ownerIdMatches =
      ownerId[0] === expOwnerId[0] &&
      ownerId[1] === expOwnerId[1] &&
      ownerId[2] === expOwnerId[2] &&
      ownerId[3] === expOwnerId[3];
  }

  const bitErrorRate = carriersFound > 0 ? disagreements / carriersFound : 1;
  const confidence = carriersFound > 0 ? Math.max(0, Math.min(1, marginSum / carriersFound)) : 0;

  return {
    bits,
    bitConfidences,
    bitErased,
    payload,
    macValid,
    ownerIdMatches,
    bitErrorRate,
    confidence,
    carriersFound,
    carriersExpected,
    foundCarrierKeys,
    missingCarrierKeys,
    mode,
    alignment,
  };
}

export async function verify(
  suspect: Structure | Mesh,
  options: {
    owner: string;
    secret: string;
    delta?: number;
    reference?: Structure | Mesh;
    repetition?: number;
    excludeHydrogens?: boolean;
    excludeWaters?: boolean;
  },
): Promise<VerifyResult> {
  const res = await extract(suspect, {
    secret: options.secret,
    delta: options.delta,
    reference: options.reference,
    expectedOwner: options.owner,
    repetition: options.repetition,
    excludeHydrogens: options.excludeHydrogens,
    excludeWaters: options.excludeWaters,
  });

  let verdict: VerifyVerdict;
  let reason: string;

  if (res.carriersFound === 0) {
    verdict = "NOT_FOUND";
    reason = "No matching carrier coordinates found.";
  } else if (res.macValid && res.ownerIdMatches) {
    verdict = "VERIFIED";
    reason = `HMAC-SHA256 tag and owner ID verified (${res.mode} mode, ${res.carriersFound}/${res.carriersExpected} carriers).`;
  } else if (res.macValid && !res.ownerIdMatches) {
    verdict = "TAMPERED";
    reason = "HMAC-SHA256 tag valid, but embedded owner ID does not match expected owner.";
  } else if (res.bitErrorRate < 0.18 && res.carriersFound >= MESH_PAYLOAD_BITS) {
    verdict = "TAMPERED";
    reason = `QIM lattice detected (${(res.bitErrorRate * 100).toFixed(1)}% BER), but HMAC-SHA256 verification failed.`;
  } else {
    verdict = "NOT_FOUND";
    reason = "No valid watermark found for this secret key.";
  }

  return { ...res, verdict, reason };
}
