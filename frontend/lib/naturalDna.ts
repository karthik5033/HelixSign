/**
 * Natural-DNA encoder: any file -> a nucleotide sequence whose statistics follow a genome-like model.
 *
 * Why it looks natural: the bytes are used as the random choices of an order-5 Markov chain.
 * A byte-wise rANS *decoder* is run over the (whitened) file, so every base is drawn from the
 * model's own probabilities. The model carries the target GC content, CpG depletion, TpA depletion,
 * AA/TT enrichment, strand symmetry (Chargaff's 2nd rule) and a hard cap on homopolymer runs.
 * Running the matching rANS *encoder* over the bases gives the bytes back, exactly.
 *
 * The profiles are synthetic: they are built from published summary statistics, not trained on a genome.
 */

export const BASE_CHARS = ["A", "C", "G", "T"] as const;
export type BaseIdx = 0 | 1 | 2 | 3;

const ORDER = 5; // context length in bases
const NCTX = 1 << (2 * ORDER);
const PB = 12; // probability resolution, bits
const T = 1 << PB;
const L = 1 << 23; // rANS lower bound
const MAX_RUN = 5; // longest allowed homopolymer
const TRAILER = 16; // bases holding the final 32-bit coder state
const MAGIC = 0x5a; // first byte must be 1..0x7f so the initial coder state lies in [L, 2^31)

export interface Profile {
  id: string;
  name: string;
  /** target fraction of G+C */
  gc: number;
  /** CpG observed/expected */
  cpg: number;
  /** TpA observed/expected */
  tpa: number;
  /** AA and TT enrichment */
  aa: number;
  note: string;
}

export const PROFILES: Profile[] = [
  { id: "human", name: "Human genome", gc: 0.41, cpg: 0.15, tpa: 0.76, aa: 1.22, note: "GC 41%, CpG depleted to about a quarter, A/T tracts" },
  { id: "ecoli", name: "E. coli", gc: 0.508, cpg: 1.0, tpa: 0.82, aa: 1.06, note: "GC 51%, no CpG depletion, codon-dense" },
  { id: "yeast", name: "Baker's yeast", gc: 0.38, cpg: 0.9, tpa: 0.8, aa: 1.25, note: "GC 38%, long A/T runs" },
  { id: "plasmodium", name: "Malaria parasite", gc: 0.195, cpg: 0.9, tpa: 0.9, aa: 1.3, note: "GC 19%, the most AT-rich genome sequenced" },
  { id: "strepto", name: "Streptomyces", gc: 0.72, cpg: 1.0, tpa: 0.6, aa: 0.9, note: "GC 72%, a GC-rich soil bacterium" },
];

const comp = (b: number) => 3 - b; // A<->T, C<->G

/** Unnormalised weight of base b after the given context (most recent base last). */
function weight(p: Profile, ctx: number, b: number, g: number): number {
  const prev = ctx & 3;
  let w = b === 1 || b === 2 ? g : 1;
  if (prev === 1 && b === 2) w *= p.cpg; // CpG
  if (prev === 3 && b === 0) w *= p.tpa; // TpA
  if ((prev === 0 && b === 0) || (prev === 3 && b === 3)) w *= p.aa; // AA, TT (mirror images)
  // Mild strand-symmetric texture: GpC and ApT are a little over-represented in real genomes.
  if (prev === 2 && b === 1) w *= 1.08;
  if (prev === 0 && b === 3) w *= 1.06;
  // Run cap: never extend a homopolymer past MAX_RUN.
  let run = true;
  for (let i = 0; i < MAX_RUN; i++) if (((ctx >> (2 * i)) & 3) !== b) run = false;
  if (run) w = 0;
  return w;
}

export interface Model {
  profile: Profile;
  /** per context: freq[4], cum[5] over T */
  freq: Uint16Array;
  cum: Uint16Array;
  prob: Float64Array;
  /** stationary distribution over contexts */
  pi: Float64Array;
  gcTarget: number;
  entropy: number;
}

const modelCache = new Map<string, Model>();

function buildTables(p: Profile, g: number) {
  const prob = new Float64Array(NCTX * 4);
  for (let c = 0; c < NCTX; c++) {
    let s = 0;
    for (let b = 0; b < 4; b++) s += weight(p, c, b, g);
    for (let b = 0; b < 4; b++) prob[c * 4 + b] = weight(p, c, b, g) / s;
  }
  return prob;
}

function stationary(prob: Float64Array): Float64Array {
  let pi = new Float64Array(NCTX).fill(1 / NCTX);
  for (let it = 0; it < 120; it++) {
    const nx = new Float64Array(NCTX);
    for (let c = 0; c < NCTX; c++) {
      const v = pi[c];
      if (v === 0) continue;
      for (let b = 0; b < 4; b++) nx[((c << 2) | b) & (NCTX - 1)] += v * prob[c * 4 + b];
    }
    pi = nx;
  }
  return pi;
}

function gcOf(pi: Float64Array) {
  let gc = 0;
  for (let c = 0; c < NCTX; c++) if ((c & 3) === 1 || (c & 3) === 2) gc += pi[c];
  return gc;
}

export function buildModel(p: Profile): Model {
  const key = `${p.id}|${p.gc}|${p.cpg}|${p.tpa}|${p.aa}`;
  const hit = modelCache.get(key);
  if (hit) return hit;
  // Bisect the G/C weight so the chain's stationary GC equals the target.
  let lo = 0.05;
  let hi = 20;
  let prob = buildTables(p, 1);
  for (let i = 0; i < 28; i++) {
    const mid = Math.sqrt(lo * hi);
    prob = buildTables(p, mid);
    if (gcOf(stationary(prob)) < p.gc) lo = mid;
    else hi = mid;
  }
  prob = buildTables(p, Math.sqrt(lo * hi));
  const pi = stationary(prob);

  const freq = new Uint16Array(NCTX * 4);
  const cum = new Uint16Array(NCTX * 5);
  let H = 0;
  for (let c = 0; c < NCTX; c++) {
    const f = [0, 0, 0, 0];
    let tot = 0;
    let big = 0;
    for (let b = 0; b < 4; b++) {
      const pr = prob[c * 4 + b];
      f[b] = pr === 0 ? 0 : Math.max(1, Math.round(pr * T));
      tot += f[b];
      if (f[b] > f[big]) big = b;
    }
    f[big] += T - tot;
    let a = 0;
    for (let b = 0; b < 4; b++) {
      freq[c * 4 + b] = f[b];
      cum[c * 5 + b] = a;
      a += f[b];
    }
    cum[c * 5 + 4] = a;
    for (let b = 0; b < 4; b++) if (f[b]) H -= pi[c] * (f[b] / T) * Math.log2(f[b] / T);
  }
  const m: Model = { profile: p, freq, cum, prob, pi, gcTarget: p.gc, entropy: H };
  modelCache.set(key, m);
  return m;
}

/** Context index from the last ORDER bases of seq ending before position i. */
const SEED_CTX = 0b0110001101; // fixed start context: "CGTCG"-like, no run

// ---------- keyed whitening ----------

function fnv(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h >>> 0;
}

export function keystream(n: number, key: string): Uint8Array {
  let a = fnv(key) || 1;
  let b = fnv(key + "\u0001") || 2;
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    // xorshift64-ish on two 32-bit lanes, then a multiply to mix
    a ^= a << 13; a >>>= 0;
    a ^= a >>> 17;
    a ^= a << 5; a >>>= 0;
    b = (Math.imul(b, 1664525) + 1013904223) >>> 0;
    out[i] = (Math.imul(a ^ b, 0x2545f491) >>> 24) & 255;
  }
  return out;
}

// ---------- the container ----------

/** [MAGIC][len u32][data] with len and data XOR-whitened. */
export function packFile(data: Uint8Array, key: string): Uint8Array {
  const plain = new Uint8Array(5 + data.length);
  plain[0] = MAGIC;
  new DataView(plain.buffer).setUint32(1, data.length);
  plain.set(data, 5);
  const ks = keystream(plain.length - 1, key);
  for (let i = 1; i < plain.length; i++) plain[i] ^= ks[i - 1];
  return plain;
}

export function unpackFile(packed: Uint8Array, key: string): Uint8Array {
  if (packed[0] !== MAGIC) throw new Error("Not a HelixSign natural-DNA stream (bad magic byte).");
  const plain = packed.slice();
  const ks = keystream(plain.length - 1, key);
  for (let i = 1; i < plain.length; i++) plain[i] ^= ks[i - 1];
  const len = new DataView(plain.buffer).getUint32(1);
  if (len > plain.length - 5) throw new Error("Wrong passphrase or damaged sequence: length field is impossible.");
  return plain.slice(5, 5 + len);
}

// ---------- rANS core ----------

export interface Step {
  i: number;
  ctx: string; // preceding bases, oldest first
  probs: [number, number, number, number];
  slot: number; // needle position on the 0..T wheel
  base: BaseIdx;
  bitsUsed: number; // -log2(p)
}

export function encodeBytes(packed: Uint8Array, model: Model, traceFirst = 0): { bases: Uint8Array; steps: Step[] } {
  if (packed.length < 4) throw new Error("Too small");
  let p = 4;
  let x = ((packed[0] << 24) | (packed[1] << 16) | (packed[2] << 8) | packed[3]) >>> 0;
  const out: number[] = [];
  const steps: Step[] = [];
  let ctx = SEED_CTX;
  const { freq, cum } = model;
  for (;;) {
    const slot = x & (T - 1);
    let s = 0;
    while (slot >= cum[ctx * 5 + s + 1]) s++;
    const f = freq[ctx * 4 + s];
    if (out.length < traceFirst) {
      steps.push({
        i: out.length,
        ctx: ctxString(ctx, out.length),
        probs: [0, 1, 2, 3].map((b) => freq[ctx * 4 + b] / T) as [number, number, number, number],
        slot,
        base: s as BaseIdx,
        bitsUsed: -Math.log2(f / T),
      });
    }
    x = f * (x >>> PB) + slot - cum[ctx * 5 + s];
    out.push(s);
    ctx = ((ctx << 2) | s) & (NCTX - 1);
    let starved = false;
    while (x < L) {
      if (p >= packed.length) { starved = true; break; }
      x = x * 256 + packed[p++];
    }
    if (starved) break;
  }
  const bases = new Uint8Array(out.length + TRAILER);
  bases.set(out);
  for (let k = 0; k < TRAILER; k++) bases[out.length + k] = (x >>> (30 - 2 * k)) & 3;
  return { bases, steps };
}

function ctxString(ctx: number, n: number): string {
  let s = "";
  for (let k = ORDER - 1; k >= 0; k--) s += BASE_CHARS[(ctx >> (2 * k)) & 3];
  return n >= ORDER ? s : s.slice(ORDER - n);
}

export function decodeBases(bases: Uint8Array, model: Model): Uint8Array {
  if (bases.length < TRAILER) throw new Error("Sequence too short.");
  const n = bases.length - TRAILER;
  let x = 0;
  for (let k = 0; k < TRAILER; k++) x = x * 4 + bases[n + k];
  x >>>= 0;
  // contexts before each base
  const ctxs = new Uint32Array(n);
  let c = SEED_CTX;
  for (let i = 0; i < n; i++) { ctxs[i] = c; c = ((c << 2) | bases[i]) & (NCTX - 1); }
  const out: number[] = [];
  const { freq, cum } = model;
  for (let i = n - 1; i >= 0; i--) {
    const s = bases[i];
    const f = freq[ctxs[i] * 4 + s];
    if (f === 0) throw new Error(`Base ${i} is impossible under this profile (run too long?).`);
    const xmax = (L >>> PB << 8) * f;
    while (x >= xmax) { out.push(x & 255); x = Math.floor(x / 256); }
    x = Math.floor(x / f) * T + (x % f) + cum[ctxs[i] * 5 + s];
  }
  const head = [(x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255];
  return Uint8Array.from([...head, ...out.reverse()]);
}

/** Bytes -> bases. */
export function fileToDna(data: Uint8Array, key: string, profile: Profile) {
  const model = buildModel(profile);
  const packed = packFile(data, key);
  const { bases, steps } = encodeBytes(packed, model, 64);
  return { bases, steps, packed, model };
}

/** Bases -> bytes. Throws on a wrong profile/passphrase. */
export function dnaToFile(bases: Uint8Array, key: string, profile: Profile): Uint8Array {
  return unpackFile(decodeBases(bases, buildModel(profile)), key);
}

// ---------- the naive baseline and the metrics ----------

/** 2 bits per base, A=00 C=01 G=10 T=11: what most "DNA storage" demos do. */
export function naiveDna(data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length * 4);
  for (let i = 0; i < data.length; i++) for (let k = 0; k < 4; k++) out[i * 4 + k] = (data[i] >> (6 - 2 * k)) & 3;
  return out;
}

export interface Metrics {
  length: number;
  gc: number;
  cpgOE: number;
  maxRun: number;
  /** min / max GC over sliding 50-base windows */
  winGcMin: number;
  winGcMax: number;
  kmer3: Float64Array; // 64 frequencies
  /** KL divergence (bits) of the observed 3-mers from the model's expectation */
  kl3: number;
  /** strand symmetry: mean |f(k) - f(revcomp k)| over 3-mers */
  asym: number;
}

export function expectedKmer3(model: Model): Float64Array {
  const e = new Float64Array(64);
  for (let c = 0; c < NCTX; c++) e[c & 63] += model.pi[c];
  return e;
}

export function measure(bases: Uint8Array, model: Model): Metrics {
  const n = bases.length;
  let gc = 0, c = 0, g = 0, cg = 0, run = 1, maxRun = 1;
  const k3 = new Float64Array(64);
  for (let i = 0; i < n; i++) {
    const b = bases[i];
    if (b === 1 || b === 2) gc++;
    if (b === 1) c++;
    if (b === 2) g++;
    if (i > 0) {
      if (bases[i - 1] === 1 && b === 2) cg++;
      if (b === bases[i - 1]) { run++; if (run > maxRun) maxRun = run; } else run = 1;
    }
    if (i >= 2) k3[(bases[i - 2] << 4) | (bases[i - 1] << 2) | b]++;
  }
  const tot = Math.max(1, n - 2);
  for (let i = 0; i < 64; i++) k3[i] /= tot;
  let wMin = 1, wMax = 0;
  const W = 50;
  if (n >= W) {
    let s = 0;
    for (let i = 0; i < n; i++) {
      if (bases[i] === 1 || bases[i] === 2) s++;
      if (i >= W && (bases[i - W] === 1 || bases[i - W] === 2)) s--;
      if (i >= W - 1) { const v = s / W; if (v < wMin) wMin = v; if (v > wMax) wMax = v; }
    }
  } else { wMin = wMax = gc / Math.max(1, n); }
  const exp = expectedKmer3(model);
  let kl = 0;
  for (let i = 0; i < 64; i++) if (k3[i] > 0) kl += k3[i] * Math.log2(k3[i] / Math.max(exp[i], 1e-9));
  const rc = (k: number) => (comp(k & 3) << 4) | (comp((k >> 2) & 3) << 2) | comp(k >> 4);
  let asym = 0;
  for (let i = 0; i < 64; i++) asym += Math.abs(k3[i] - k3[rc(i)]);
  return {
    length: n,
    gc: gc / Math.max(1, n),
    cpgOE: c && g ? (cg / Math.max(1, n - 1)) / ((c / n) * (g / n)) : 0,
    maxRun,
    winGcMin: wMin,
    winGcMax: wMax,
    kmer3: k3,
    kl3: kl,
    asym: asym / 64,
  };
}

export const basesToString = (b: Uint8Array, from = 0, to = b.length) => {
  let s = "";
  for (let i = from; i < to; i++) s += BASE_CHARS[b[i]];
  return s;
};

// ---------- dinucleotide spectrum (16 bins, index = first*4 + second) ----------

export function dinucFreq(bases: Uint8Array): Float64Array {
  const d = new Float64Array(16);
  for (let i = 1; i < bases.length; i++) d[(bases[i - 1] << 2) | bases[i]]++;
  const t = Math.max(1, bases.length - 1);
  for (let i = 0; i < 16; i++) d[i] /= t;
  return d;
}

export function expectedDinuc(model: Model): Float64Array {
  const d = new Float64Array(16);
  for (let c = 0; c < NCTX; c++) for (let b = 0; b < 4; b++) d[((c & 3) << 2) | b] += model.pi[c] * model.prob[c * 4 + b];
  return d;
}
