import benchmark from '../../data/benchmark.json';

/**
 * Steganalysis results, frozen at build time by `ml/training/export_benchmark.py`.
 *
 * These cannot be computed per request. AUC is a property of a corpus of
 * sequences, not of one sequence, so any endpoint that returns a "stealth AUC"
 * for a single construct is reporting a number that does not mean what it says.
 * The honest split is: per-request detector probabilities (below, from the ML
 * service when it is attached), and corpus-level AUC from this artifact.
 */
export interface SchemeDetectorResult {
  /** AUC of a detector trained on this same scheme — the real threat model. */
  informedAuc: number | null;
  informedStd: number | null;
  /** AUC of the best detector trained on a *different* scheme. Reported only
   *  to show how much it understates detectability. */
  uninformedAucBest: number | null;
}

export interface SchemeResult {
  scheme: string;
  label: string;
  description: string;
  kmer: SchemeDetectorResult;
  cnn: SchemeDetectorResult;
}

export interface FrontierPoint {
  carrierSites: number;
  informedAuc: number;
  slackBits: number | null;
}

export interface Benchmark {
  generated: string;
  source: string;
  threatModel: string;
  corpus: {
    host: string;
    trainGenes: number | null;
    testGenes: number | null;
    seeds: number[] | null;
    partitioning: string;
  };
  detectors: Array<{ id: string; label: string }>;
  schemes: SchemeResult[];
  capacityStealthFrontier: {
    note: string;
    bitsPerSiteApprox: number;
    points: FrontierPoint[];
  };
  caveats: string[];
}

export function getBenchmark(): Benchmark {
  return benchmark as unknown as Benchmark;
}

export function getScheme(scheme: string): SchemeResult | undefined {
  return getBenchmark().schemes.find((s) => s.scheme === scheme);
}

/** Informed-warden AUC for a scheme, or null if that scheme was not evaluated. */
export function informedAuc(
  scheme: string,
  detector: 'kmer' | 'cnn' = 'kmer',
): number | null {
  return getScheme(scheme)?.[detector].informedAuc ?? null;
}
