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

import { bytesToBits } from "./wobbleStamp.ts";
import { atomKey, type Mesh, type Structure } from "./structureFormats.ts";

export const MESH_PAYLOAD_BITS = 96;
export const DEFAULT_QIM_DELTA = 0.006;

const HKDF_SALT = new TextEncoder().encode("HelixSign-Mesh-v1");

export interface EmbedOptions {
  owner: string;
  secret: string;
  delta?: number;
  timestampMin?: number;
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
  if (!(delta / 4 > 0.0005)) {
    throw new Error(`QIM step delta (${delta}) must satisfy delta/4 > 0.0005 for 3-decimal rounding safety.`);
  }

  const { selectionKey, directionKey, macKey } = await deriveSubkeys(options.secret);

  // Collect eligible carriers (never move H or HOH waters in protein structures)
  const eligible: { index: number; key: string }[] = [];
  if (isStructure(input)) {
    for (let i = 0; i < input.atoms.length; i++) {
      const a = input.atoms[i];
      if (a.element.trim().toUpperCase() === "H") continue;
      if (a.resName.trim().toUpperCase() === "HOH") continue;
      eligible.push({ index: i, key: atomKey(a) });
    }
  } else {
    const nVerts = Math.floor(input.vertices.length / 3);
    for (let i = 0; i < nVerts; i++) {
      eligible.push({ index: i, key: String(i) });
    }
  }

  const repetition = Math.max(3, Math.floor(eligible.length / MESH_PAYLOAD_BITS));
  const carrierCount = MESH_PAYLOAD_BITS * repetition;
  if (eligible.length < carrierCount) {
    throw new Error(
      `Insufficient eligible carriers (${eligible.length}) for ${MESH_PAYLOAD_BITS} bits at R=${repetition} (need ${carrierCount}).`,
    );
  }

  // Structure fingerprint = SHA-256 of sorted carrier keys
  const sortedKeys = eligible.map((e) => e.key).sort();
  const fingerprint = await webSha256(utf8(sortedKeys.join("\n")));

  // 96-bit payload: [ownerId:32][timestampMin:32][macTag:32]
  const ownerHash = await webSha256(utf8(options.owner));
  const ownerId = ownerHash.subarray(0, 4);
  const tsMin = options.timestampMin ?? Math.floor(Date.now() / 60000);
  const tsBytes = u32be(tsMin);
  const macFull = await webHmac(macKey, concatBytes(ownerId, tsBytes, fingerprint));
  const macTag = macFull.subarray(0, 4);
  const payload = concatBytes(ownerId, tsBytes, macTag);
  const payloadBits = bytesToBits(payload); // length 96

  // Keyed carrier ranking by HMAC(selectionKey, key)
  const ranked = await Promise.all(
    eligible.map(async (item) => {
      const tag = await webHmac(selectionKey, utf8(item.key));
      return { ...item, rankHex: bytesToHex(tag.subarray(0, 16)) };
    }),
  );
  ranked.sort((a, b) => (a.rankHex < b.rankHex ? -1 : a.rankHex > b.rankHex ? 1 : a.key < b.key ? -1 : 1));
  const chosen = ranked.slice(0, carrierCount);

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
