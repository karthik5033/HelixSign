/**
 * HelixSign API Client — connects the frontend directly to the Express/Next.js backend (:3001)
 * and Python FastAPI ML microservice (:8000).
 */

export interface HealthStatus {
  status: string;
  version: string;
  stubsActive: boolean;
  mlServiceConnected: boolean;
  databaseConnected: boolean;
}

export interface StampResult {
  stampId: string;
  owner: string;
  project: string;
  batch: string;
  originalSequenceLength: number;
  stampedSequence: string;
  proteinTranslation: string;
  proteinIdentityPercent: number;
  mutations: Array<{
    codonIndex: number;
    fromCodon: string;
    toCodon: string;
    aminoAcid: string;
  }>;
  stats: {
    gcBefore: number;
    gcAfter: number;
    caiSimilarity: number;
    longestHomopolymer: number;
    capacityUsed: number;
    capacityTotal: number;
  };
  createdAt: string;
}

export interface VerifyResult {
  status: "verified" | "partially_recovered" | "not_found";
  data: {
    owner: string;
    project: string;
    batch: string;
    ownerCode?: number;
    projectCode?: number;
    batchCode?: number;
    tilesDecoded?: number;
    errorsCorrected: number;
    erasures?: number;
    confidenceScore: number;
    similarity?: number;
    aligned?: boolean;
    carrierCount?: number;
    timestamp?: string;
  } | null;
}

export interface StealthBenchmarkScheme {
  scheme: string;
  label: string;
  informedKmerAuc: number;
  informedCnnAuc: number;
  uninformedKmerAuc: number;
}

export interface StealthBenchmarkSummary {
  threatModel: string;
  generated: string;
  corpus: {
    host: string;
    trainGenes: number;
    testGenes: number;
    seeds: number[];
    partitioning: string;
  };
  schemes: StealthBenchmarkScheme[];
  activeEmbedder: string;
  activeEmbedderInformedKmerAuc: number | null;
  caveats: string[];
}

export interface StealthResult {
  scoreSource: "ml-service" | "synthetic-stub";
  kmerProbability: number;
  cnnProbability: number;
  wildtype?: {
    kmerDetectorProb: number;
    cnnDetectorProb: number;
  };
  naiveTag?: {
    kmerDetectorProb: number;
    cnnDetectorProb: number;
  };
  helixSign?: {
    kmerDetectorProb: number;
    cnnDetectorProb: number;
  };
  benchmark?: StealthBenchmarkSummary;
  degraded?: boolean;
}

export interface StressResult {
  substitutionRate: number;
  indelRate: number;
  trials: number;
  recoveryRate: number;
  averageErrorsCorrected?: number;
  meanErrorsCorrected?: number;
  meanErasures?: number;
  breakdownThresholdReached?: boolean;
  curve?: Array<{
    noiseRate: number;
    recoveryPercent: number;
  }>;
  sampleResults?: Array<{
    trial: number;
    status: string;
    errors: number;
    erasures: number;
    mutationsApplied: number;
  }>;
}

export interface AttackResult {
  attackType: "mutation" | "trimming" | "deletion" | "synonymous_recode";
  intensity: number;
  watermarkSurvived: boolean;
  proteinIntact: boolean;
  mutationsApplied: number;
  recoveryConfidence: number;
  breakPointEstimated: number;
}

export interface TraceMatch {
  stampId: string;
  owner: string;
  project: string;
  batch: string;
  similarityPercent: number;
  confidence: number;
  tamperedRegions: Array<{
    start: number;
    end: number;
    type: string;
  }>;
}

export interface RegistryItem {
  id: string;
  ownerName?: string;
  owner?: string;
  projectName?: string;
  project?: string;
  batchName?: string;
  batch?: string;
  host?: string;
  geneName?: string | null;
  sequenceHash: string;
  originalSequenceHash?: string;
  stampedSequence?: string;
  carrierPositions?: number[];
  capacityUsed: number;
  capacityTotal?: number;
  createdAt: string;
}

const API_TIMEOUT = 15000;

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(options?.headers || {}),
      },
    });
    if (!res.ok) {
      const errorBody = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status}: ${errorBody || res.statusText}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function getHealthStatus(): Promise<HealthStatus> {
  try {
    return await request<HealthStatus>("/api/health");
  } catch {
    return {
      status: "degraded",
      version: "0.1.0",
      stubsActive: false,
      mlServiceConnected: false,
      databaseConnected: false,
    };
  }
}

export async function stampConstruct(params: {
  ownerName: string;
  projectName: string;
  batchName: string;
  sequence: string;
  host?: string;
  geneName?: string;
}): Promise<{ status: string; data: StampResult }> {
  return await request<{ status: string; data: StampResult }>("/api/stamp", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function verifyConstruct(sequence: string): Promise<VerifyResult> {
  return await request<VerifyResult>("/api/verify", {
    method: "POST",
    body: JSON.stringify({ sequence }),
  });
}

export async function traceConstruct(suspectSequence: string): Promise<{ data: { matches: TraceMatch[] } }> {
  return await request<{ data: { matches: TraceMatch[] } }>("/api/trace", {
    method: "POST",
    body: JSON.stringify({ suspectSequence }),
  });
}

export async function runStealthCheck(
  sequence: string,
  originalSequence?: string,
): Promise<StealthResult> {
  const res = await request<any>("/api/stealth", {
    method: "POST",
    body: JSON.stringify({
      sequence,
      ...(originalSequence ? { originalSequence } : {}),
    }),
  });
  const data = res?.data ?? res;
  return {
    scoreSource: data?.scoreSource === "ml-service" ? "ml-service" : "synthetic-stub",
    kmerProbability: data?.helixSign?.kmerDetectorProb ?? data?.kmerProbability ?? 0,
    cnnProbability: data?.helixSign?.cnnDetectorProb ?? data?.cnnProbability ?? 0,
    wildtype: data?.wildtype,
    naiveTag: data?.naiveTag,
    helixSign: data?.helixSign,
    benchmark: data?.benchmark,
    degraded: data?.degraded,
  };
}

export async function runStressTest(params: {
  sequence: string;
  substitutionRate: number;
  indelRate?: number;
  trials?: number;
  seed?: number;
}): Promise<{ status?: string; data: StressResult }> {
  return await request<{ status?: string; data: StressResult }>("/api/stress", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function runAttackSimulation(params: {
  sequence: string;
  attackType:
    | "random_mutation"
    | "trim_ends"
    | "delete_block"
    | "shuffle_synonymous"
    | "resynonymize_fraction"
    | "mutation"
    | "trimming"
    | "deletion"
    | "synonymous_recode";
  intensity: number;
}): Promise<{ data: AttackResult }> {
  return await request<{ data: AttackResult }>("/api/attack", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function fetchRegistry(): Promise<RegistryItem[]> {
  try {
    const res = await request<any>("/api/registry");
    if (!res) return [];
    if (Array.isArray(res)) return res;
    if (Array.isArray(res.stamps)) return res.stamps;
    if (Array.isArray(res.data?.stamps)) return res.data.stamps;
    if (Array.isArray(res.data)) return res.data;
    return [];
  } catch {
    return [];
  }
}

export async function simulateChannel(params: {
  sequence: string;
  substitutionRate: number;
  indelRate: number;
  seed?: number;
}): Promise<{ noisySequence: string; mutationsApplied: number }> {
  return await request<{ noisySequence: string; mutationsApplied: number }>("/ml/channel", {
    method: "POST",
    body: JSON.stringify(params),
  });
}
