// Browser mirror of backend/src/core/crypto.ts, carrier.ts and payload.ts (WebCrypto instead of node:crypto),
// so the stego simulation can show what a key does. Same constants, same byte layout, same shuffle:
// with DEMO_KEY it reproduces the backend's carrier positions exactly (checked by stegoKeys.check.ts).

export const HKDF_INFO = "HelixSign-Carrier-v1";
export const CARRIER_SALT = "HelixSign-Carrier-Salt-v1";
export const MAC_CONTEXT = "HelixSign-Payload-MAC-v1";
/** MASTER_KEY from backend/tests/setup.ts: the key simulationData.ts was generated with. A public test key, never a real one. */
export const DEMO_KEY = "11".repeat(32);

/** Bit pair per amino acid: the top two codons of EC_K12_CODON_RANKING in backend/src/core/codons.ts. [bit 0, bit 1]. */
export const BIT_PAIRS: Record<string, [string, string]> = {
  F: ["TTC", "TTT"], L: ["CTG", "TTA"], I: ["ATC", "ATT"], V: ["GTG", "GTT"], S: ["AGC", "TCT"],
  P: ["CCG", "CCA"], T: ["ACC", "ACG"], A: ["GCG", "GCA"], Y: ["TAC", "TAT"], H: ["CAT", "CAC"],
  Q: ["CAG", "CAA"], N: ["AAC", "AAT"], K: ["AAA", "AAG"], D: ["GAT", "GAC"], E: ["GAA", "GAG"],
  C: ["TGC", "TGT"], R: ["CGT", "CGC"],
};
const CODON_BIT: Record<string, 0 | 1> = Object.fromEntries(
  Object.values(BIT_PAIRS).flatMap(([zero, one]) => [[zero, 0], [one, 1]]),
);

const enc = new TextEncoder();
const subtle = () => globalThis.crypto.subtle;
type Bytes = Uint8Array<ArrayBuffer>;
const bytes = (data: Uint8Array): Bytes => Uint8Array.from(data);
const concat = (...parts: Uint8Array[]): Bytes => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

/** getMasterKey(): 64 hex chars are the key itself; anything else is SHA-256 of the text. */
export async function masterKeyFrom(input: string): Promise<Bytes> {
  const raw = input.trim();
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Uint8Array.from(raw.match(/../g)!.map((h) => parseInt(h, 16)));
  return new Uint8Array(await subtle().digest("SHA-256", enc.encode(raw)));
}

async function hkdf(ikm: Uint8Array, salt: Uint8Array, info: string): Promise<Bytes> {
  const key = await subtle().importKey("raw", bytes(ikm), "HKDF", false, ["deriveBits"]);
  const bits = await subtle().deriveBits({ name: "HKDF", hash: "SHA-256", salt: bytes(salt), info: enc.encode(info) }, key, 256);
  return new Uint8Array(bits);
}

async function hmac(key: Uint8Array, data: Uint8Array): Promise<Bytes> {
  const k = await subtle().importKey("raw", bytes(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await subtle().sign("HMAC", k, bytes(data)));
}

/** buildCarrierLayout: HKDF -> HMAC-DRBG -> Fisher-Yates over the eligible codon indices. */
export async function carrierPositions(master: Uint8Array, eligible: readonly number[], sequenceLength: number): Promise<number[]> {
  const seed = await hkdf(master, enc.encode(CARRIER_SALT), `${HKDF_INFO}|length=${sequenceLength}`);
  let counter = 0;
  let block = new Uint8Array(0);
  let offset = 0;
  const nextUint32 = async () => {
    if (offset + 4 > block.length) {
      const c = new Uint8Array(8);
      new DataView(c.buffer).setBigUint64(0, BigInt(counter++));
      block = await hmac(seed, c);
      offset = 0;
    }
    const v = new DataView(block.buffer).getUint32(offset);
    offset += 4;
    return v;
  };
  const nextInt = async (max: number) => {
    const limit = Math.floor(0x1_0000_0000 / max) * max;
    let v = await nextUint32();
    while (v >= limit) v = await nextUint32();
    return v % max;
  };
  const items = [...eligible];
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = await nextInt(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** truncatedHmac16 with the per-owner key HKDF(master, salt = owner code, info = HKDF_INFO). */
export async function payloadMac(master: Uint8Array, firstSix: Uint8Array): Promise<number> {
  const ownerKey = await hkdf(master, firstSix.subarray(0, 2), HKDF_INFO);
  const digest = await hmac(ownerKey, concat(enc.encode(MAC_CONTEXT), firstSix));
  return (digest[0] << 8) | digest[1];
}

export function aminoAcidOf(codon: string): string | undefined {
  for (const [aa, pair] of Object.entries(BIT_PAIRS)) if (pair.includes(codon)) return aa;
  return undefined;
}

/** embedCodeword: carrier i takes bit (i mod 128) of the codeword. `aminoAcids[c]` is the residue of codon c. */
export function stampSequence(sequence: string, aminoAcids: string, positions: readonly number[], bits: string): string {
  const out = sequence.split("");
  positions.forEach((codon, i) => {
    const target = BIT_PAIRS[aminoAcids[codon]][Number(bits[i % 128])];
    out.splice(codon * 3, 3, ...target);
  });
  return out.join("");
}

export interface DecodeAttempt {
  positions: number[];
  /** How many of the first 64 guessed carriers are true carriers for the same bit. */
  aligned: number;
  payloadHex: string[];
  codes: [number, number, number];
  mac: number;
  expectedMac: number;
  macValid: boolean;
}

/**
 * Read the 64 payload bits from the first 64 carriers the key points to and check the MAC under that key.
 * shortcut: skips tile voting and Reed-Solomon (the untouched demo gene needs neither), unlike verifyService.
 */
export async function attemptDecode(
  keyText: string,
  stamped: string,
  eligible: readonly number[],
  truePositions: readonly number[],
): Promise<DecodeAttempt> {
  const master = await masterKeyFrom(keyText);
  const positions = await carrierPositions(master, eligible, stamped.length);
  const bits = positions.slice(0, 64).map((c) => CODON_BIT[stamped.slice(c * 3, c * 3 + 3)] ?? 0);
  const payload = new Uint8Array(8);
  bits.forEach((b, i) => (payload[i >> 3] |= b << (7 - (i & 7))));
  const view = new DataView(payload.buffer);
  const mac = view.getUint16(6);
  const expectedMac = await payloadMac(master, payload.subarray(0, 6));
  return {
    positions,
    aligned: positions.slice(0, 64).filter((c, i) => c === truePositions[i]).length,
    payloadHex: [...payload].map((b) => b.toString(16).toUpperCase().padStart(2, "0")),
    codes: [view.getUint16(0), view.getUint16(2), view.getUint16(4)],
    mac,
    expectedMac,
    macValid: mac === expectedMac,
  };
}
