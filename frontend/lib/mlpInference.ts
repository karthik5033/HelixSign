/**
 * In-browser forward pass and evaluation for the NumPy-trained MLP stored in safetensors.
 * Reads layer names and shapes dynamically from the safetensors header.
 */

import type { SafetensorsFile } from "./safetensors.ts";

export interface DigitsTestSet {
  dataset?: string;
  seed?: number;
  X_test: number[][];
  y_test: number[];
}

export interface MlpEvalResult {
  accuracy: number;
  confusionMatrix: number[][];
  perClassAccuracy: number[];
  predictions: number[];
}

interface LinearLayer {
  prefix: string;
  weight: Float32Array;
  bias: Float32Array;
  inDim: number;
  outDim: number;
}

function extractLinearLayers(file: SafetensorsFile): LinearLayer[] {
  const seen = new Set<string>();
  const layers: LinearLayer[] = [];

  for (const name of file.headerOrder) {
    if (!name.endsWith(".weight")) continue;
    const prefix = name.slice(0, -".weight".length);
    if (seen.has(prefix)) continue;
    const wEntry = file.tensors[name];
    const bEntry = file.tensors[`${prefix}.bias`];
    if (!wEntry?.data || !bEntry?.data || wEntry.shape.length !== 2 || bEntry.shape.length !== 1) {
      continue;
    }
    seen.add(prefix);
    layers.push({
      prefix,
      weight: wEntry.data,
      bias: bEntry.data,
      inDim: wEntry.shape[0],
      outDim: wEntry.shape[1],
    });
  }

  // Chain layers by matching inDim === prev.outDim if headerOrder was reversed/reordered
  if (layers.length > 1) {
    const dfs = (chain: LinearLayer[], used: Set<LinearLayer>): LinearLayer[] | null => {
      if (chain.length === layers.length) return chain;
      const prev = chain[chain.length - 1];
      for (const cand of layers) {
        if (!used.has(cand) && cand.inDim === prev.outDim) {
          used.add(cand);
          const res = dfs([...chain, cand], used);
          if (res) return res;
          used.delete(cand);
        }
      }
      return null;
    };

    for (const start of layers) {
      const res = dfs([start], new Set([start]));
      if (res) return res;
    }
  }

  return layers;
}

function softmaxInPlace(logits: Float32Array): Float32Array {
  let maxVal = -Infinity;
  for (let i = 0; i < logits.length; i++) {
    if (logits[i] > maxVal) maxVal = logits[i];
  }
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    const e = Math.exp(logits[i] - maxVal);
    logits[i] = e;
    sum += e;
  }
  if (sum > 0) {
    for (let i = 0; i < logits.length; i++) logits[i] /= sum;
  }
  return logits;
}

export function forwardMlp(file: SafetensorsFile, input: Float32Array | number[]): Float32Array {
  const layers = extractLinearLayers(file);
  if (layers.length === 0) {
    throw new Error("No linear weight/bias layer pairs found in safetensors file.");
  }

  let act = new Float32Array(input.length);
  for (let i = 0; i < input.length; i++) act[i] = input[i];

  for (let lIdx = 0; lIdx < layers.length; lIdx++) {
    const { weight, bias, inDim, outDim } = layers[lIdx];
    if (act.length !== inDim) {
      throw new Error(`Layer ${layers[lIdx].prefix} expects ${inDim} inputs, got ${act.length}.`);
    }
    const next = new Float32Array(outDim);
    const isLast = lIdx === layers.length - 1;

    for (let j = 0; j < outDim; j++) {
      let sum = bias[j];
      for (let i = 0; i < inDim; i++) {
        sum += act[i] * weight[i * outDim + j];
      }
      next[j] = !isLast && sum < 0 ? 0 : sum;
    }
    act = next;
  }

  return softmaxInPlace(act);
}

export function evaluate(file: SafetensorsFile, testSet: DigitsTestSet): MlpEvalResult {
  const layers = extractLinearLayers(file);
  const numClasses = layers.length > 0 ? layers[layers.length - 1].outDim : 10;
  const confusionMatrix = Array.from({ length: numClasses }, () => new Array<number>(numClasses).fill(0));
  const predictions: number[] = [];

  let correct = 0;
  for (let s = 0; s < testSet.X_test.length; s++) {
    const probs = forwardMlp(file, testSet.X_test[s]);
    let bestIdx = 0;
    let bestProb = probs[0];
    for (let c = 1; c < probs.length; c++) {
      if (probs[c] > bestProb) {
        bestProb = probs[c];
        bestIdx = c;
      }
    }
    predictions.push(bestIdx);
    const actual = testSet.y_test[s];
    if (actual >= 0 && actual < numClasses && bestIdx >= 0 && bestIdx < numClasses) {
      confusionMatrix[actual][bestIdx]++;
    }
    if (bestIdx === actual) correct++;
  }

  const perClassAccuracy = confusionMatrix.map((row, c) => {
    const total = row.reduce((a, b) => a + b, 0);
    return total > 0 ? row[c] / total : 0;
  });

  return {
    accuracy: testSet.X_test.length > 0 ? correct / testSet.X_test.length : 0,
    confusionMatrix,
    perClassAccuracy,
    predictions,
  };
}
