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

// Informed-warden AUCs (k-mer / CNN), mean of 3 seeds at M=64 carriers: ml/artifacts/informed_warden_full.json.
// dpe_neural is not in that run; its numbers come from the six-scheme informed_warden_v2.json run.
// Note: the live stampService tiles all eligible codons (e.g., 209 on sfGFP), which is more detectable than M=64.
// The detector knows the algorithm and trains on stamps made with another key; 0.5 = can't tell.
export const WARDEN = [
  { scheme: "naive", short: "naive", kmer: 0.9996, cnn: 0.9736 },
  { scheme: "helixsign", short: "rank-2 (live)", kmer: 0.9132, cnn: 0.7369 },
  { scheme: "dpe_global", short: "DPE global", kmer: 0.8032, cnn: 0.6066 },
  { scheme: "dpe_gene", short: "DPE gene", kmer: 0.7962, cnn: 0.5977 },
  { scheme: "dpe_context", short: "DPE context", kmer: 0.7388, cnn: 0.5590 },
  { scheme: "dpe_neural", short: "DPE NMC (v2 run)", kmer: 0.7945, cnn: 0.5854 },
];
