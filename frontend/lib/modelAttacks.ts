/**
 * Seeded in-browser attacks on safetensors weights + unified attack matrix runner.
 * Fine-tuning rows are loaded from offline Python experiment outputs (results.json).
 */

import {
  bfloat16ToFloat32,
  float16ToFloat32,
  float32ToBfloat16,
  float32ToFloat16,
  parseSafetensors,
  serializeSafetensors,
  setTensorFloat32,
  type SafetensorsFile,
} from "./safetensors.ts";
import {
  buildProjectionVector,
  deriveModelSubkeys,
  embedFingerprint,
  extractFingerprint,
  MODEL_TOTAL_PROJECTIONS,
  select2dTensorNames,
} from "./modelFingerprint.ts";
import { evaluate, type DigitsTestSet } from "./mlpInference.ts";

function cloneFile(file: SafetensorsFile): SafetensorsFile {
  return parseSafetensors(serializeSafetensors(file));
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export function modelFp16Cast(file: SafetensorsFile): SafetensorsFile {
  const out = cloneFile(file);
  for (const name of out.headerOrder) {
    const t = out.tensors[name];
    if (!t?.data || t.shape.length !== 2) continue;
    const next = new Float32Array(t.data.length);
    for (let i = 0; i < t.data.length; i++) {
      next[i] = float16ToFloat32(float32ToFloat16(t.data[i]));
    }
    setTensorFloat32(out, name, next);
  }
  return out;
}

export function modelBf16Cast(file: SafetensorsFile): SafetensorsFile {
  const out = cloneFile(file);
  for (const name of out.headerOrder) {
    const t = out.tensors[name];
    if (!t?.data || t.shape.length !== 2) continue;
    const next = new Float32Array(t.data.length);
    for (let i = 0; i < t.data.length; i++) {
      next[i] = bfloat16ToFloat32(float32ToBfloat16(t.data[i]));
    }
    setTensorFloat32(out, name, next);
  }
  return out;
}

export function modelInt8Quantize(file: SafetensorsFile): SafetensorsFile {
  const out = cloneFile(file);
  for (const name of out.headerOrder) {
    const t = out.tensors[name];
    if (!t?.data || t.shape.length !== 2) continue;
    let maxAbs = 0;
    for (let i = 0; i < t.data.length; i++) {
      const a = Math.abs(t.data[i]);
      if (a > maxAbs) maxAbs = a;
    }
    const scale = maxAbs > 0 ? maxAbs / 127 : 1;
    const next = new Float32Array(t.data.length);
    for (let i = 0; i < t.data.length; i++) {
      const q = Math.max(-127, Math.min(127, Math.round(t.data[i] / scale)));
      next[i] = Math.fround(q * scale);
    }
    setTensorFloat32(out, name, next);
  }
  return out;
}

export function modelMagnitudePrune(file: SafetensorsFile, fraction: number): SafetensorsFile {
  const out = cloneFile(file);
  for (const name of out.headerOrder) {
    const t = out.tensors[name];
    if (!t?.data || t.shape.length !== 2) continue;
    const mags = Array.from(t.data, (v) => Math.abs(v)).sort((a, b) => a - b);
    const idx = Math.min(mags.length - 1, Math.max(0, Math.floor(fraction * (mags.length - 1))));
    const thresh = mags[idx];
    const next = new Float32Array(t.data.length);
    for (let i = 0; i < t.data.length; i++) {
      next[i] = Math.abs(t.data[i]) >= thresh ? t.data[i] : 0;
    }
    setTensorFloat32(out, name, next);
  }
  return out;
}

export function modelGaussianNoise(file: SafetensorsFile, sigmaMult: number, seed = 101): SafetensorsFile {
  const rng = mulberry32(seed);
  const out = cloneFile(file);
  for (const name of out.headerOrder) {
    const t = out.tensors[name];
    if (!t?.data || t.shape.length !== 2) continue;
    let sum = 0;
    for (let i = 0; i < t.data.length; i++) sum += t.data[i];
    const mean = sum / t.data.length;
    let varSum = 0;
    for (let i = 0; i < t.data.length; i++) {
      const d = t.data[i] - mean;
      varSum += d * d;
    }
    const std = Math.sqrt(varSum / t.data.length);
    const next = new Float32Array(t.data.length);
    for (let i = 0; i < t.data.length; i++) {
      next[i] = Math.fround(t.data[i] + gaussian(rng) * sigmaMult * std);
    }
    setTensorFloat32(out, name, next);
  }
  return out;
}

export function modelRenameReorder(file: SafetensorsFile): SafetensorsFile {
  const renameMap: Record<string, string> = {
    "fc1.weight": "layer_a.weight",
    "fc1.bias": "layer_a.bias",
    "fc2.weight": "layer_b.weight",
    "fc2.bias": "layer_b.bias",
    "fc3.weight": "layer_c.weight",
    "fc3.bias": "layer_c.bias",
  };
  const out = cloneFile(file);
  const newOrder = [...out.headerOrder].reverse().map((k) => renameMap[k] ?? k);
  const newTensors: SafetensorsFile["tensors"] = {};
  for (const oldName of out.headerOrder) {
    const newName = renameMap[oldName] ?? oldName;
    const entry = out.tensors[oldName];
    newTensors[newName] = { ...entry, name: newName };
  }
  return {
    headerOrder: newOrder,
    metadata: out.metadata,
    tensors: newTensors,
  };
}

export interface OfflineAttackJsonRow {
  attack: string;
  params: string;
  accuracy: number;
  payloadBer: number;
  projectionBer: number;
  verdict: "VERIFIED" | "TAMPERED" | "NOT_FOUND";
  meanAbsMargin: number;
}

export interface ModelAttackRow {
  attack: string;
  params: string;
  accuracy: number;
  accuracyDelta: number;
  ber: number;
  minMargin: number;
  verdict: "VERIFIED" | "TAMPERED" | "NOT_FOUND";
  source: "browser" | "offline";
  note?: string;
  attackedFile?: SafetensorsFile;
}

export async function runModelAttackMatrix(
  fingerprinted: SafetensorsFile,
  baseline: SafetensorsFile,
  testSet: DigitsTestSet,
  secret: string,
  options?: {
    expectedOwner?: string;
    offlineAttacks?: OfflineAttackJsonRow[];
  },
): Promise<ModelAttackRow[]> {
  const baseAcc = evaluate(baseline, testSet).accuracy;
  const names = select2dTensorNames(fingerprinted);
  let totalN = 0;
  for (const name of names) totalN += fingerprinted.tensors[name].data!.length;
  const { projKey } = await deriveModelSubkeys(secret);
  const precomputedProjections = await Promise.all(
    Array.from({ length: MODEL_TOTAL_PROJECTIONS }, (_, j) => buildProjectionVector(projKey, j, totalN)),
  );

  const cleanExt = await extractFingerprint(fingerprinted, {
    secret,
    expectedOwner: options?.expectedOwner,
    precomputedProjections,
  });

  const rows: ModelAttackRow[] = [];

  const evalRow = async (
    attack: string,
    params: string,
    attacked: SafetensorsFile,
    probeSecret = secret,
  ) => {
    const evalRes = evaluate(attacked, testSet);
    const ext = await extractFingerprint(attacked, {
      secret: probeSecret,
      expectedOwner: options?.expectedOwner,
      precomputedProjections: probeSecret === secret ? precomputedProjections : undefined,
    });
    let bitDiff = 0;
    for (let i = 0; i < ext.bits.length; i++) {
      if (ext.bits[i] !== cleanExt.bits[i]) bitDiff++;
    }
    const ber = bitDiff / ext.bits.length;
    const minMargin = ext.margins.reduce((m, v) => (v < m ? v : m), Infinity);
    rows.push({
      attack,
      params,
      accuracy: evalRes.accuracy,
      accuracyDelta: evalRes.accuracy - baseAcc,
      ber,
      minMargin,
      verdict: ext.verdict,
      source: "browser",
      attackedFile: attacked,
    });
  };

  await evalRow("clean", "none", fingerprinted);
  await evalRow("fp16_cast", "float16 -> float32", modelFp16Cast(fingerprinted));
  await evalRow("bf16_cast", "bfloat16 -> float32", modelBf16Cast(fingerprinted));
  await evalRow("int8_quantize", "symmetric per-tensor", modelInt8Quantize(fingerprinted));
  await evalRow("prune_magnitude", "fraction=0.10", modelMagnitudePrune(fingerprinted, 0.1));
  await evalRow("prune_magnitude", "fraction=0.30", modelMagnitudePrune(fingerprinted, 0.3));
  await evalRow("prune_magnitude", "fraction=0.50", modelMagnitudePrune(fingerprinted, 0.5));
  await evalRow("gaussian_noise", "sigma=0.1*std", modelGaussianNoise(fingerprinted, 0.1));
  await evalRow("gaussian_noise", "sigma=0.5*std", modelGaussianNoise(fingerprinted, 0.5));
  await evalRow("gaussian_noise", "sigma=1.0*std", modelGaussianNoise(fingerprinted, 1.0));
  await evalRow("rename_reorder", "renamed + reversed keys", modelRenameReorder(fingerprinted));

  const overwritten = await embedFingerprint(fingerprinted, {
    owner: "Attacker Lab",
    secret: "attacker-overwrite-secret",
  });
  await evalRow("overwrite_fingerprint", "second key embed", overwritten.file);
  await evalRow("wrong_key", "secret=wrong-key", fingerprinted, "wrong-key");

  if (options?.offlineAttacks) {
    for (const off of options.offlineAttacks) {
      if (off.attack !== "fine_tune") continue;
      rows.push({
        attack: off.attack,
        params: off.params,
        accuracy: off.accuracy,
        accuracyDelta: off.accuracy - baseAcc,
        ber: off.payloadBer,
        minMargin: off.meanAbsMargin,
        verdict: off.verdict,
        source: "offline",
        note: "computed offline in ml/fingerprint/run_experiments.py",
      });
    }
  }

  return rows;
}
