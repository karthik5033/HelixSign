/**
 * Measured figures behind /research.
 *
 * Every number here is copied from a committed artifact under ml/artifacts/.
 * `decoder` records what information the decoder held when the number was
 * produced: "key-only" is a real verification result, "reference-assisted" is
 * an oracle upper bound (the decoder was given the unmutated amino-acid
 * sequence and the encoder's true carrier positions).
 */

export type Decoder = "key-only" | "reference-assisted" | "n/a";

export interface SeriesPoint {
  x: number;
  y: number;
}

export interface Series {
  id: string;
  label: string;
  color: string;
  dashed?: boolean;
  points: SeriesPoint[];
}

export const INK = "#171717";
export const MUTED = "#6b7280";
export const FAINT = "#9ca3af";
export const RULE = "#e5e7eb";
export const CORAL = "#f97316";

/* ---------------------------------------------------------------- phase 00 */
/* ml/artifacts/noise_benchmark.json — 5 genes x 30 trials, raw carrier-bit
   recovery with no error correction applied. */

export const SUBSTITUTION_CURVE: Series = {
  id: "substitution",
  label: "Substitutions",
  color: INK,
  points: [
    { x: 0.1, y: 100.0 },
    { x: 0.5, y: 99.45 },
    { x: 1, y: 97.67 },
    { x: 2, y: 96.88 },
    { x: 3, y: 95.0 },
    { x: 5, y: 92.86 },
  ],
};

/* ---------------------------------------------------------------- phase 01 */

export const INDEL_CURVES: Series[] = [
  {
    id: "insertion",
    label: "Insertions",
    color: FAINT,
    dashed: true,
    points: [
      { x: 0.1, y: 28.0 },
      { x: 0.5, y: 0.67 },
      { x: 1, y: 0.0 },
      { x: 2, y: 0.0 },
    ],
  },
  {
    id: "deletion",
    label: "Deletions",
    color: MUTED,
    dashed: true,
    points: [
      { x: 0.1, y: 28.67 },
      { x: 0.5, y: 0.67 },
      { x: 1, y: 0.0 },
      { x: 2, y: 0.0 },
    ],
  },
  {
    id: "combined",
    label: "Combined indels",
    color: CORAL,
    points: [
      { x: 0.1, y: 45.01 },
      { x: 0.5, y: 16.78 },
      { x: 1, y: 12.6 },
      { x: 2, y: 5.84 },
    ],
  },
];

export const ERASURE_AT = [
  { rate: "0.1%", erased: 54.7 },
  { rate: "0.5%", erased: 80.0 },
  { rate: "1.0%", erased: 84.7 },
  { rate: "2.0%", erased: 92.0 },
];

/* ----------------------------------------------------------- phases 02 / 04 */
/* ml/artifacts/c1_blind_benchmark.json — 5 held-out genes x 30 trials x 4
   rates = 600 trials per arm. */

export interface ArmRow {
  rate: string;
  indexBaseline: { bit: number; postRs: number };
  blind: { bit: number; postRs: number };
  oracle: { bit: number; postRs: number };
}

export const THREE_ARM: ArmRow[] = [
  {
    rate: "0.1%",
    indexBaseline: { bit: 67.53, postRs: 34.0 },
    blind: { bit: 97.93, postRs: 93.33 },
    oracle: { bit: 98.45, postRs: 93.33 },
  },
  {
    rate: "0.5%",
    indexBaseline: { bit: 51.46, postRs: 2.0 },
    blind: { bit: 89.48, postRs: 68.67 },
    oracle: { bit: 94.14, postRs: 72.0 },
  },
  {
    rate: "1.0%",
    indexBaseline: { bit: 50.87, postRs: 0.67 },
    blind: { bit: 79.43, postRs: 40.0 },
    oracle: { bit: 86.59, postRs: 45.33 },
  },
  {
    rate: "2.0%",
    indexBaseline: { bit: 50.61, postRs: 0.0 },
    blind: { bit: 64.84, postRs: 10.67 },
    oracle: { bit: 76.08, postRs: 12.0 },
  },
];

/* ---------------------------------------------------------------- phase 05 */
/* ml/artifacts/informed_warden_v2.json — matched condition (detector trained
   and tested on the same scheme, different watermark key, disjoint genes),
   3 seeds, 64 carrier sites, 6 slack bits, 2,400 train / 568 test. */

export interface WardenRow {
  id: string;
  label: string;
  note: string;
  kmer: number;
  kmerStd: number;
  cnn: number;
  cnnStd: number;
}

export const WARDEN: WardenRow[] = [
  { id: "naive", label: "Naive embedding", note: "Rarest synonymous codon per carrier", kmer: 0.9996, kmerStd: 0.0, cnn: 0.9821, cnnStd: 0.016 },
  { id: "helixsign", label: "HelixSign (shipped)", note: "Keyed HKDF carriers, RS(16,8)", kmer: 0.914, kmerStd: 0.0066, cnn: 0.7572, cnnStd: 0.0116 },
  { id: "dpe_global", label: "DPE · global", note: "Corpus codon distribution preserved", kmer: 0.8054, kmerStd: 0.0097, cnn: 0.6049, cnnStd: 0.007 },
  { id: "dpe_gene", label: "DPE · per-gene", note: "Host gene's own distribution", kmer: 0.7953, kmerStd: 0.0138, cnn: 0.6073, cnnStd: 0.0038 },
  { id: "dpe_neural", label: "DPE · neural", note: "Neural model codon (NMC) proposal", kmer: 0.7945, kmerStd: 0.0124, cnn: 0.5854, cnnStd: 0.0145 },
  { id: "dpe_context", label: "DPE · context", note: "Dicodon context-conditioned", kmer: 0.7361, kmerStd: 0.0118, cnn: 0.5625, cnnStd: 0.0071 },
];

export const NMC_SURPRISAL_AUC = [
  { id: "dpe_global", label: "DPE · global", auc: 0.6433 },
  { id: "dpe_context", label: "DPE · context", auc: 0.6323 },
  { id: "helixsign", label: "HelixSign", auc: 0.598 },
  { id: "dpe_neural", label: "DPE · neural", auc: 0.5144 },
];

/* ---------------------------------------------------------------- phase 06 */
/* ml/artifacts/phase5_experiments.json */

export interface FrontierPoint {
  id: string;
  label: string;
  kmerAuc: number;
  postRs: number;
  decoder: Decoder;
  condition: string;
  /** Hand-placed label offset, in chart units, so labels never collide. */
  dx: number;
  dy: number;
  anchor: "start" | "middle" | "end";
}

export const FRONTIER: FrontierPoint[] = [
  { id: "hedges", label: "HEDGES, all carriers", kmerAuc: 0.9904, postRs: 61.33, decoder: "reference-assisted", condition: "0.5% indel, 150 trials", dx: 14, dy: -4, anchor: "start" },
  { id: "dp160", label: "DP-HEDGES M=160", kmerAuc: 0.948, postRs: 94.44, decoder: "reference-assisted", condition: "gap 2 · 0.1% indel, 90 trials", dx: 14, dy: -2, anchor: "start" },
  { id: "sparse160", label: "Sparse HEDGES M=160", kmerAuc: 0.9778, postRs: 55.56, decoder: "reference-assisted", condition: "0.5% indel, 90 trials", dx: 14, dy: 22, anchor: "start" },
  { id: "dpramp", label: "DP-HEDGES ramp, pos ≥ 15", kmerAuc: 0.9192, postRs: 50.0, decoder: "reference-assisted", condition: "0.5% indel, 90 trials", dx: 0, dy: 34, anchor: "middle" },
  { id: "blind", label: "Content-anchored, blind", kmerAuc: 0.914, postRs: 93.33, decoder: "key-only", condition: "0.1% indel, 150 trials", dx: -14, dy: -2, anchor: "end" },
];

export const ATTACK_SERIES: Series[] = [
  {
    id: "helixsign",
    label: "HelixSign",
    color: CORAL,
    points: [
      { x: 0, y: 100 },
      { x: 25, y: 86.0 },
      { x: 50, y: 66.77 },
      { x: 75, y: 51.89 },
      { x: 100, y: 46.88 },
    ],
  },
  {
    id: "hedges",
    label: "HEDGES / DP-HEDGES",
    color: INK,
    points: [
      { x: 0, y: 100 },
      { x: 25, y: 54.48 },
      { x: 50, y: 48.7 },
      { x: 75, y: 49.16 },
      { x: 100, y: 50.47 },
    ],
  },
  {
    id: "dpe",
    label: "DPE · context",
    color: MUTED,
    dashed: true,
    points: [
      { x: 0, y: 100 },
      { x: 25, y: 52.42 },
      { x: 50, y: 46.84 },
      { x: 75, y: 44.5 },
      { x: 100, y: 42.5 },
    ],
  },
];

export interface FitnessRow {
  scheme: string;
  gc5: number;
  hairpin: number;
  forbidden: number;
  cai: number;
  homopolymer: number;
}

export const FITNESS: FitnessRow[] = [
  { scheme: "HelixSign (shipped)", gc5: 7.0, hairpin: 40, forbidden: 7, cai: 0.0142, homopolymer: 4 },
  { scheme: "DPE · context", gc5: 0.0, hairpin: 0, forbidden: 11, cai: -0.021, homopolymer: 9 },
  { scheme: "DPE · neural", gc5: 0.0, hairpin: 0, forbidden: 14, cai: -0.0209, homopolymer: 10 },
  { scheme: "DP-HEDGES ramp", gc5: 0.0, hairpin: 0, forbidden: 18, cai: -0.0126, homopolymer: 11 },
];

/* ------------------------------------------------------------- the journey */
/* Bit recovery at 0.5% combined indel, one channel throughout. Hollow nodes
   were produced by the reference-assisted decoder and are upper bounds. */

export interface TraceNode {
  phase: string;
  anchor: string;
  short: string;
  value: number | null;
  decoder: Decoder;
  caption: string;
}

export const TRACE: TraceNode[] = [
  { phase: "00", anchor: "phase-00", short: "Shipped", value: null, decoder: "n/a", caption: "Substitutions only — 99.5% at 0.5%" },
  { phase: "01", anchor: "phase-01", short: "Indels", value: 16.78, decoder: "key-only", caption: "16.8% — the mark desynchronises" },
  { phase: "02", anchor: "phase-02", short: "Anchors", value: 94.14, decoder: "reference-assisted", caption: "94.1% — later withdrawn" },
  { phase: "03", anchor: "phase-03", short: "Audit", value: null, decoder: "n/a", caption: "Headline withdrawn: the decoder held the reference" },
  { phase: "04", anchor: "phase-04", short: "Blind", value: 89.48, decoder: "key-only", caption: "89.5% — key and sequence only" },
  { phase: "05", anchor: "phase-05", short: "Warden", value: 79.13, decoder: "reference-assisted", caption: "79.1% — traded for a quieter mark" },
  { phase: "06", anchor: "phase-06", short: "Attacks", value: null, decoder: "n/a", caption: "Re-encoding attack: no payload past 25% coverage" },
  { phase: "07", anchor: "phase-07", short: "Standing", value: null, decoder: "n/a", caption: "Where it stands: 93.3% blind at 0.1% indel" },
];

export const STANDING = {
  blindPostRs01: 93.33,
  blindPostRs05: 68.67,
  oracleGap: 3.3,
  cnnAucBest: 0.5625,
  proteinIdentity: 100,
  trialsPerArm: 600,
  tests: 108,
  multiHost: "5 / 5",
  nmcBitsPerSite: 1.53,
};
