/**
 * Tests for in-browser MLP inference and model weight attack matrix.
 * Run: npm run test:model
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSafetensors } from "../lib/safetensors.ts";
import { evaluate, type DigitsTestSet } from "../lib/mlpInference.ts";
import { runModelAttackMatrix } from "../lib/modelAttacks.ts";

let fails = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) {
    fails++;
    console.error("FAIL:", msg);
  }
};

const __dir = dirname(fileURLToPath(import.meta.url));
const MODEL_DIR = join(__dir, "..", "public", "samples", "model");

function loadSf(name: string) {
  const bytes = readFileSync(join(MODEL_DIR, name));
  return parseSafetensors(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
}

const baseline = loadSf("baseline.safetensors");
const fingerprinted = loadSf("fingerprinted.safetensors");
const testSet = JSON.parse(readFileSync(join(MODEL_DIR, "digits_test.json"), "utf8")) as DigitsTestSet;
const results = JSON.parse(readFileSync(join(MODEL_DIR, "results.json"), "utf8"));
const cc = JSON.parse(readFileSync(join(MODEL_DIR, "crosscheck.json"), "utf8"));

// 1. Accuracy reproduces Python results.json exactly
const baseEval = evaluate(baseline, testSet);
const fpEval = evaluate(fingerprinted, testSet);
ok(
  Math.abs(baseEval.accuracy - results.accuracyBefore) < 1e-5,
  `baseline accuracy ${baseEval.accuracy.toFixed(6)} matches Python ${results.accuracyBefore}`,
);
ok(
  Math.abs(fpEval.accuracy - results.accuracyAfter) < 1e-5,
  `fingerprinted accuracy ${fpEval.accuracy.toFixed(6)} matches Python ${results.accuracyAfter}`,
);
ok(baseEval.confusionMatrix.length === 10 && baseEval.perClassAccuracy.length === 10, "10-class confusion matrix");

// 2. Attack matrix runs in < 3 s and includes browser + offline fine-tune rows
const t0 = Date.now();
const rows = await runModelAttackMatrix(fingerprinted, baseline, testSet, cc.secret, {
  expectedOwner: cc.owner,
  offlineAttacks: results.attacks,
});
const elapsedMs = Date.now() - t0;
ok(elapsedMs < 3000, `model attack matrix ran in ${elapsedMs}ms (< 3000ms)`);

const findRow = (attack: string, paramsPrefix?: string) =>
  rows.find((r) => r.attack === attack && (!paramsPrefix || r.params.startsWith(paramsPrefix)));

ok(findRow("clean")?.verdict === "VERIFIED", "clean VERIFIED");
ok(findRow("fp16_cast")?.verdict === "VERIFIED", "fp16_cast VERIFIED");
ok(findRow("int8_quantize")?.verdict === "VERIFIED", "int8_quantize VERIFIED");
ok(findRow("prune_magnitude", "fraction=0.30")?.verdict === "VERIFIED", "prune 30% VERIFIED");
ok(findRow("wrong_key")?.verdict === "NOT_FOUND", "wrong_key NOT_FOUND");
ok(
  rows.filter((r) => r.attack === "fine_tune" && r.source === "offline").length === 3,
  "3 offline fine_tune rows included",
);

if (fails > 0) {
  console.error(`${fails} check(s) failed`);
  process.exit(1);
}
console.log(`modelAttacks.test.ts: all checks passed (${rows.length} rows in ${elapsedMs}ms)`);
