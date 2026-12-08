// Derived data for the hiding steps of /simulation: the real sfGFP stamp (from SIM) and the stealth numbers.
import { SIM } from "./simulationData";
import { stampSequence } from "./stegoKeys";
import { BENCHMARK_PRESETS } from "@/lib/codonMetrics";

export const GFP = BENCHMARK_PRESETS.find((p) => p.id === "sfgfp-cassette")!;
export const ELIGIBLE = [...SIM.eligibility].flatMap((c, i) => (c === "1" ? [i] : []));
/** sfGFP after embedCodeword under the demo key; its SHA-256 equals SIM.stampedHash (scripts/check-stego-keys.mjs). */
export const STAMPED = stampSequence(GFP.sequence, GFP.wildtypePeptide, SIM.positions, SIM.bits);

const gc = (s: string) => (100 * [...s].filter((b) => b === "G" || b === "C").length) / s.length;
export const GC_WINDOW_CODONS = 24;
/** GC % per 24-codon window, before and after stamping. */
export const GC_WINDOWS = Array.from({ length: Math.ceil(SIM.codonCount / GC_WINDOW_CODONS) }, (_, w) => {
  const a = w * GC_WINDOW_CODONS * 3;
  const b = Math.min(a + GC_WINDOW_CODONS * 3, GFP.sequence.length);
  return { before: gc(GFP.sequence.slice(a, b)), after: gc(STAMPED.slice(a, b)) };
});

// Informed-warden AUCs (k-mer / CNN), mean of 3 seeds: ml/artifacts/informed_warden_v2.json.
// The detector knows the algorithm and trains on stamps made with another key; 0.5 = can't tell.
export const WARDEN = [
  { scheme: "naive", short: "naive", kmer: 1.0, cnn: 0.982 },
  { scheme: "helixsign", short: "rank-2 (live)", kmer: 0.914, cnn: 0.757 },
  { scheme: "dpe_global", short: "DPE global", kmer: 0.805, cnn: 0.605 },
  { scheme: "dpe_gene", short: "DPE gene", kmer: 0.795, cnn: 0.607 },
  { scheme: "dpe_context", short: "DPE context", kmer: 0.736, cnn: 0.563 },
  { scheme: "dpe_neural", short: "DPE NMC", kmer: 0.794, cnn: 0.585 },
];
