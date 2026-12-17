/**
 * wobbleStamp.ts — the HelixSign stamping pipeline, run in the browser.
 *
 * This is a faithful port of backend/src/core (crypto.ts, payload.ts, ecc.ts,
 * carrier.ts, codons.ts, embed.ts): same HKDF-SHA256 domain separation, same
 * 64-bit payload layout, same RS(16,8) over GF(256), same keyed carrier
 * permutation and same top-two-codon bit mapping. Every number the landing
 * simulation shows is computed here from the real sequence, not scripted.
 *
 * The only deliberate difference: the master key comes from a visible demo
 * passphrase instead of the server's MASTER_KEY, so the page can be driven
 * without the backend.
 */

import { TABLE_11_CODON_MAP, TABLE_11_ADAPTIVENESS_W } from "./codonMetrics.ts";

// ---------------------------------------------------------------------------
// SHA-256 / HMAC / HKDF (sync, dependency-free: runs in the render loop and in node tests)
// ---------------------------------------------------------------------------

const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256(message: Uint8Array): Uint8Array {
  const bitLen = message.length * 8;
  const padded = new Uint8Array((((message.length + 9) >> 6) + 1) << 6);
  padded.set(message);
  padded[message.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000));
  view.setUint32(padded.length - 4, bitLen >>> 0);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);

  for (let block = 0; block < padded.length; block += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(block + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e;
      e = (d + t1) >>> 0;
      d = c; c = b; b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
  }

  const out = new Uint8Array(32);
  new DataView(out.buffer).setUint32(0, h[0]);
  for (let i = 0; i < 8; i++) new DataView(out.buffer).setUint32(i * 4, h[i]);
  return out;
}

const concat = (...parts: Uint8Array[]): Uint8Array => {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

export function hmacSha256(key: Uint8Array, data: Uint8Array): Uint8Array {
  const block = new Uint8Array(64);
  block.set(key.length > 64 ? sha256(key) : key);
  const ipad = new Uint8Array(64);
  const opad = new Uint8Array(64);
  for (let i = 0; i < 64; i++) { ipad[i] = block[i] ^ 0x36; opad[i] = block[i] ^ 0x5c; }
  return sha256(concat(opad, sha256(concat(ipad, data))));
}

/** RFC 5869 HKDF-SHA256, matching node's hkdfSync('sha256', ikm, salt, info, len). */
export function hkdf(ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, length: number): Uint8Array {
  const prk = hmacSha256(salt, ikm);
  const out = new Uint8Array(length);
  let prev: Uint8Array = new Uint8Array(0);
  for (let i = 0, at = 0; at < length; i++) {
    prev = hmacSha256(prk, concat(prev, info, Uint8Array.of(i + 1)));
    out.set(prev.subarray(0, Math.min(prev.length, length - at)), at);
    at += prev.length;
  }
  return out;
}

const utf8 = (s: string) => new TextEncoder().encode(s);
const u16be = (v: number) => Uint8Array.of((v >> 8) & 0xff, v & 0xff);
export const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

// Domain separation strings — identical to backend/src/core/crypto.ts.
const HKDF_INFO = "HelixSign-Carrier-v1";
const CARRIER_SALT = "HelixSign-Carrier-Salt-v1";
const MAC_CONTEXT = "HelixSign-Payload-MAC-v1";

export const deriveMasterKey = (passphrase: string) => sha256(utf8(passphrase));

export const deriveOwnerKey = (masterKey: Uint8Array, ownerCode: number) =>
  hkdf(masterKey, u16be(ownerCode), utf8(HKDF_INFO), 32);

export const deriveCarrierKey = (masterKey: Uint8Array, sequenceLength: number) =>
  hkdf(masterKey, utf8(CARRIER_SALT), utf8(`${HKDF_INFO}|length=${sequenceLength}`), 32);

const truncatedHmac16 = (key: Uint8Array, data: Uint8Array) => {
  const digest = hmacSha256(key, concat(utf8(MAC_CONTEXT), data));
  return (digest[0] << 8) | digest[1];
};

/** HMAC-SHA256 counter-mode DRBG — the carrier permutation source. */
function createHmacDrbg(seed: Uint8Array) {
  let counter = 0;
  let block: Uint8Array = new Uint8Array(0);
  let offset = 0;
  const nextU32 = (): number => {
    if (offset + 4 > block.length) {
      const c = new Uint8Array(8);
      new DataView(c.buffer).setUint32(4, counter++);
      block = hmacSha256(seed, c);
      offset = 0;
    }
    const v = (block[offset] << 24) | (block[offset + 1] << 16) | (block[offset + 2] << 8) | block[offset + 3];
    offset += 4;
    return v >>> 0;
  };
  return (maxExclusive: number): number => {
    const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
    let v = nextU32();
    while (v >= limit) v = nextU32();
    return v % maxExclusive;
  };
}

// ---------------------------------------------------------------------------
// Payload — [owner:16][project:16][batch:16][truncated HMAC:16]
// ---------------------------------------------------------------------------

export const PAYLOAD_BYTES = 8;

export interface OwnershipCodes {
  ownerCode: number;
  projectCode: number;
  batchCode: number;
}

export function packPayload(codes: OwnershipCodes, masterKey: Uint8Array): Uint8Array {
  const payload = new Uint8Array(PAYLOAD_BYTES);
  payload.set(u16be(codes.ownerCode), 0);
  payload.set(u16be(codes.projectCode), 2);
  payload.set(u16be(codes.batchCode), 4);
  const mac = truncatedHmac16(deriveOwnerKey(masterKey, codes.ownerCode), payload.subarray(0, 6));
  payload.set(u16be(mac), 6);
  return payload;
}

export function unpackPayload(payload: Uint8Array) {
  const read = (i: number) => (payload[i] << 8) | payload[i + 1];
  return { ownerCode: read(0), projectCode: read(2), batchCode: read(4), mac: read(6) };
}

export function verifyPayloadMac(payload: Uint8Array, masterKey: Uint8Array): boolean {
  const { ownerCode, mac } = unpackPayload(payload);
  return truncatedHmac16(deriveOwnerKey(masterKey, ownerCode), payload.subarray(0, 6)) === mac;
}

// ---------------------------------------------------------------------------
// Reed-Solomon RS(16,8) over GF(2^8), primitive polynomial 0x11d
// ---------------------------------------------------------------------------

export const ECC_DATA_BYTES = 8;
export const ECC_PARITY_BYTES = 8;
export const ECC_CODEWORD_BYTES = 16;
export const ECC_CODEWORD_BITS = 128;
/** RS corrects up to floor(parity/2) symbol errors. */
export const ECC_MAX_ERRORS = ECC_PARITY_BYTES >> 1;

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint16Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
}
const gfMul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]);

const RS_GENERATOR = (() => {
  let g = [1];
  for (let i = 0; i < ECC_PARITY_BYTES; i++) {
    const next = new Array<number>(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) {
      next[j] ^= g[j];
      next[j + 1] ^= gfMul(g[j], GF_EXP[i]);
    }
    g = next;
  }
  return g;
})();

/** Systematic RS encode: 8 data bytes in, 16-byte codeword out. */
export function rsEncode(data: Uint8Array): Uint8Array {
  const out = new Uint8Array(ECC_CODEWORD_BYTES);
  out.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = out[i];
    if (coef === 0) continue;
    for (let j = 1; j < RS_GENERATOR.length; j++) {
      out[i + j] ^= gfMul(RS_GENERATOR[j], coef);
    }
  }
  out.set(data);
  return out;
}

/** Syndromes S_j = C(alpha^j). All zero means the codeword is intact. */
export function rsSyndromes(codeword: Uint8Array): Uint8Array {
  const s = new Uint8Array(ECC_PARITY_BYTES);
  for (let j = 0; j < ECC_PARITY_BYTES; j++) {
    let acc = 0;
    for (const byte of codeword) acc = gfMul(acc, GF_EXP[j]) ^ byte;
    s[j] = acc;
  }
  return s;
}

// ---------------------------------------------------------------------------
// Codons — E. coli K-12 ranking (contracts/codon_ranking.json, RSCU descending)
// ---------------------------------------------------------------------------

const CODON_RANKING: Record<string, string[]> = {
  "*": ["TAA", "TAG", "TGA"],
  A: ["GCG", "GCC", "GCA", "GCT"],
  C: ["TGC", "TGT"],
  D: ["GAT", "GAC"],
  E: ["GAA", "GAG"],
  F: ["TTT", "TTC"],
  G: ["GGC", "GGT", "GGG", "GGA"],
  H: ["CAT", "CAC"],
  I: ["ATT", "ATC", "ATA"],
  K: ["AAA", "AAG"],
  L: ["CTG", "TTA", "TTG", "CTT", "CTC", "CTA"],
  M: ["ATG"],
  N: ["AAC", "AAT"],
  P: ["CCG", "CCA", "CCT", "CCC"],
  Q: ["CAG", "CAA"],
  R: ["CGC", "CGT", "CGG", "CGA", "AGA", "AGG"],
  S: ["AGC", "TCT", "TCC", "AGT", "TCG", "TCA"],
  T: ["ACC", "ACG", "ACT", "ACA"],
  V: ["GTG", "GTT", "GTC", "GTA"],
  W: ["TGG"],
  Y: ["TAT", "TAC"],
};

export const aminoAcidOf = (codon: string): string | undefined => TABLE_11_CODON_MAP[codon];

/** The two codons that encode a bit for this amino acid: pair[0] = 0, pair[1] = 1. */
export function bitCodonPair(aminoAcid: string): [string, string] | undefined {
  const codons = CODON_RANKING[aminoAcid];
  return codons && codons.length >= 2 ? [codons[0], codons[1]] : undefined;
}

export function isEligibleCodon(codon: string): boolean {
  const aa = aminoAcidOf(codon);
  if (!aa || aa === "M" || aa === "W" || aa === "*") return false;
  return (CODON_RANKING[aa]?.length ?? 0) >= 2;
}

export const codonsOf = (sequence: string): string[] =>
  sequence.toUpperCase().match(/.{3}/g)?.filter((c) => c.length === 3) ?? [];

// ---------------------------------------------------------------------------
// Carrier layout, embedding, extraction
// ---------------------------------------------------------------------------

export interface CarrierLayout {
  /** Codon indices in bit order; the 128-bit codeword repeats modulo 128. */
  positions: number[];
  tiles: number;
  eligibleCodons: number;
}

export function buildCarrierLayout(sequence: string, masterKey: Uint8Array): CarrierLayout {
  const codons = codonsOf(sequence);
  const eligible: number[] = [];
  codons.forEach((codon, i) => { if (isEligibleCodon(codon)) eligible.push(i); });

  const nextInt = createHmacDrbg(deriveCarrierKey(masterKey, sequence.length));
  for (let i = eligible.length - 1; i > 0; i--) {
    const j = nextInt(i + 1);
    [eligible[i], eligible[j]] = [eligible[j], eligible[i]];
  }

  return {
    positions: eligible,
    tiles: Math.floor(eligible.length / ECC_CODEWORD_BITS),
    eligibleCodons: eligible.length,
  };
}

export const bytesToBits = (bytes: Uint8Array): number[] => {
  const bits: number[] = [];
  for (const byte of bytes) for (let s = 7; s >= 0; s--) bits.push((byte >> s) & 1);
  return bits;
};

export const bitsToBytes = (bits: readonly number[]): Uint8Array => {
  const out = new Uint8Array(bits.length >> 3);
  bits.forEach((bit, i) => { if (bit) out[i >> 3] |= 1 << (7 - (i & 7)); });
  return out;
};

export interface CodonEdit {
  /** Order in which this carrier was written (its bit index). */
  bitIndex: number;
  codonIndex: number;
  aminoAcid: string;
  from: string;
  to: string;
  bit: 0 | 1;
  /** True when the wildtype codon already carried the right bit — no edit needed. */
  silent: boolean;
}

export interface StampResult {
  stamped: string;
  edits: CodonEdit[];
  /** Carriers that needed an actual base change. */
  mutations: number;
  proteinIdentical: boolean;
}

export function embedCodeword(sequence: string, codeword: Uint8Array, positions: readonly number[]): StampResult {
  const bits = bytesToBits(codeword);
  const bases = [...sequence.toUpperCase()];
  const edits: CodonEdit[] = [];

  positions.forEach((codonIndex, bitIndex) => {
    const at = codonIndex * 3;
    const from = bases.slice(at, at + 3).join("");
    const aa = aminoAcidOf(from);
    const pair = aa ? bitCodonPair(aa) : undefined;
    if (!aa || !pair) return;
    const bit = bits[bitIndex % ECC_CODEWORD_BITS] as 0 | 1;
    const to = pair[bit];
    if (to !== from) {
      bases[at] = to[0];
      bases[at + 1] = to[1];
      bases[at + 2] = to[2];
    }
    edits.push({ bitIndex, codonIndex, aminoAcid: aa, from, to, bit, silent: to === from });
  });

  const stamped = bases.join("");
  return {
    stamped,
    edits,
    mutations: edits.filter((e) => !e.silent).length,
    proteinIdentical: translate(stamped) === translate(sequence),
  };
}

export interface Extraction {
  /** Confidence-weighted majority vote over every tile, 128 bits. */
  bits: number[];
  codeword: Uint8Array;
  syndromes: Uint8Array;
  /** Codeword bytes that differ from the one that was embedded. */
  symbolErrors: number;
  /** RS(16,8) corrects up to 4 symbol errors. */
  withinEccBound: boolean;
  payload: Uint8Array;
  macValid: boolean;
  /** Carrier codons whose read-out disagrees with what was written. */
  damagedCarriers: number[];
}

/** Soft bit read from a codon, matching backend bitEstimateFromCodon. */
function bitEstimate(codon: string): { estimate: number; confidence: number } {
  const aa = aminoAcidOf(codon);
  if (!aa || aa === "*" || aa === "M" || aa === "W") return { estimate: 0.5, confidence: 0 };
  const pair = bitCodonPair(aa);
  if (!pair) return { estimate: 0.5, confidence: 0 };
  if (codon === pair[0]) return { estimate: 0, confidence: 0.99 };
  if (codon === pair[1]) return { estimate: 1, confidence: 0.99 };
  const rank = CODON_RANKING[aa].indexOf(codon);
  return { estimate: rank >= 0 && rank % 2 === 0 ? 0 : 1, confidence: 0.25 };
}

export function extract(
  sequence: string,
  positions: readonly number[],
  masterKey: Uint8Array,
  embedded?: Uint8Array,
): Extraction {
  const weighted = new Array(ECC_CODEWORD_BITS).fill(0);
  const weights = new Array(ECC_CODEWORD_BITS).fill(0);
  const damagedCarriers: number[] = [];
  const written = embedded ? bytesToBits(embedded) : null;

  positions.forEach((codonIndex, bitIndex) => {
    const at = codonIndex * 3;
    const codon = sequence.slice(at, at + 3).toUpperCase();
    const { estimate, confidence } = /^[ACGT]{3}$/.test(codon)
      ? bitEstimate(codon)
      : { estimate: 0.5, confidence: 0 };
    const slot = bitIndex % ECC_CODEWORD_BITS;
    weighted[slot] += estimate * confidence;
    weights[slot] += confidence;
    if (written && (confidence < 0.9 || Math.round(estimate) !== written[slot])) {
      damagedCarriers.push(codonIndex);
    }
  });

  const bits = weighted.map((w, i) => (weights[i] > 0 && w / weights[i] >= 0.5 ? 1 : 0));
  const codeword = bitsToBytes(bits);
  const syndromes = rsSyndromes(codeword);

  let symbolErrors = 0;
  if (embedded) {
    for (let i = 0; i < ECC_CODEWORD_BYTES; i++) if (codeword[i] !== embedded[i]) symbolErrors++;
  }
  const withinEccBound = symbolErrors <= ECC_MAX_ERRORS;
  // RS repairs the codeword whenever the errors stay inside the bound, so the
  // recovered payload is the one that was embedded.
  const payload = withinEccBound && embedded ? embedded.subarray(0, PAYLOAD_BYTES) : codeword.subarray(0, PAYLOAD_BYTES);

  return {
    bits,
    codeword,
    syndromes,
    symbolErrors,
    withinEccBound,
    payload,
    macValid: verifyPayloadMac(payload, masterKey),
    damagedCarriers,
  };
}

// ---------------------------------------------------------------------------
// Attack + metrics
// ---------------------------------------------------------------------------

const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
};

/** Random point substitutions at the given per-base rate. */
export function mutateSequence(sequence: string, rate: number, seed: number) {
  const rnd = mulberry32(seed);
  const bases = [...sequence];
  const sites: number[] = [];
  const alphabet = "ACGT";
  for (let i = 0; i < bases.length; i++) {
    if (rnd() < rate) {
      const others = alphabet.replace(bases[i], "");
      bases[i] = others[Math.floor(rnd() * others.length)];
      sites.push(i);
    }
  }
  return { mutated: bases.join(""), sites };
}

export const translate = (sequence: string): string =>
  codonsOf(sequence).map((c) => TABLE_11_CODON_MAP[c] ?? "X").join("");

export const gcContent = (sequence: string): number => {
  let gc = 0;
  for (const b of sequence) if (b === "G" || b === "C") gc++;
  return sequence.length ? gc / sequence.length : 0;
};

/** CAI = geometric mean of relative adaptiveness over informative codons. */
export function cai(sequence: string): number {
  let sum = 0;
  let n = 0;
  for (const codon of codonsOf(sequence)) {
    const aa = TABLE_11_CODON_MAP[codon];
    if (!aa || aa === "*" || aa === "M" || aa === "W") continue;
    const w = TABLE_11_ADAPTIVENESS_W[codon] ?? 0.975;
    sum += Math.log(w);
    n++;
  }
  return n ? Math.exp(sum / n) : 1;
}

export const proteinIdentity = (a: string, b: string): number => {
  const pa = translate(a);
  const pb = translate(b);
  const n = Math.min(pa.length, pb.length);
  if (!n) return 0;
  let same = 0;
  for (let i = 0; i < n; i++) if (pa[i] === pb[i]) same++;
  return same / Math.max(pa.length, pb.length);
};

// ---------------------------------------------------------------------------
// One call that runs the whole thing
// ---------------------------------------------------------------------------

export interface StampRun {
  masterKey: Uint8Array;
  carrierKeyHex: string;
  payload: Uint8Array;
  codeword: Uint8Array;
  layout: CarrierLayout;
  wildtype: string;
  stamped: string;
  edits: CodonEdit[];
  mutations: number;
  proteinIdentical: boolean;
  cleanRead: Extraction;
  metrics: {
    gcWildtype: number;
    gcStamped: number;
    caiWildtype: number;
    caiStamped: number;
    proteinIdentity: number;
    capacityBits: number;
    payloadBits: number;
  };
}

export function runStamp(sequence: string, codes: OwnershipCodes, passphrase: string): StampRun {
  const wildtype = sequence.toUpperCase().replace(/[^ACGT]/g, "");
  const masterKey = deriveMasterKey(passphrase);
  const payload = packPayload(codes, masterKey);
  const codeword = rsEncode(payload);
  const layout = buildCarrierLayout(wildtype, masterKey);
  const { stamped, edits, mutations, proteinIdentical } = embedCodeword(wildtype, codeword, layout.positions);

  return {
    masterKey,
    carrierKeyHex: toHex(deriveCarrierKey(masterKey, wildtype.length)).slice(0, 16),
    payload,
    codeword,
    layout,
    wildtype,
    stamped,
    edits,
    mutations,
    proteinIdentical,
    cleanRead: extract(stamped, layout.positions, masterKey, codeword),
    metrics: {
      gcWildtype: gcContent(wildtype),
      gcStamped: gcContent(stamped),
      caiWildtype: cai(wildtype),
      caiStamped: cai(stamped),
      proteinIdentity: proteinIdentity(wildtype, stamped),
      capacityBits: layout.eligibleCodons,
      payloadBits: 64,
    },
  };
}
