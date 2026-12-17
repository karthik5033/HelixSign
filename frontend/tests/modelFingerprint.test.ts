/**
 * Cross-language tests for frontend/lib/modelFingerprint.ts vs ml/fingerprint/fingerprint.py.
 * Run: npm run test:model
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSafetensors, serializeSafetensors } from "../lib/safetensors.ts";
import {
  buildProjectionVector,
  deriveModelSubkeys,
  embedFingerprint,
  extractFingerprint,
} from "../lib/modelFingerprint.ts";

let fails = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) {
    fails++;
    console.error("FAIL:", msg);
  }
};

const __dir = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dir, "..", "..");
const MODEL_DIR = join(__dir, "..", "public", "samples", "model");

function loadSf(name: string) {
  const bytes = readFileSync(join(MODEL_DIR, name));
  return parseSafetensors(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
}

// 1. Cross-check projection indices/values & payload bits against Python crosscheck.json
const cc = JSON.parse(readFileSync(join(MODEL_DIR, "crosscheck.json"), "utf8"));
const { projKey } = await deriveModelSubkeys(cc.secret);
const proj0 = await buildProjectionVector(projKey, 0, cc.weightCount);
for (let i = 0; i < 16; i++) {
  ok(proj0.indices[i] === cc.proj0First16Indices[i], `proj0 index[${i}] matches Python`);
  ok(Math.abs(proj0.values[i] - cc.proj0First16Values[i]) < 1e-6, `proj0 value[${i}] matches Python`);
}

// 2. TS extract on Python-fingerprinted model -> VERIFIED with Python's owner id
const pyFp = loadSf("fingerprinted.safetensors");
const tsExtOnPy = await extractFingerprint(pyFp, { secret: cc.secret, expectedOwner: cc.owner });
ok(tsExtOnPy.verdict === "VERIFIED", `TS extract on Python model = ${tsExtOnPy.verdict}`);
ok(tsExtOnPy.macValid === true, "TS MAC valid on Python model");
ok(tsExtOnPy.ownerId === cc.expectedPayloadHex.slice(0, 8), "ownerId matches Python");
ok(JSON.stringify(tsExtOnPy.bits) === JSON.stringify(cc.expectedPayloadBits), "payload bits match Python");

// 3. TS embed on baseline -> Python CLI extract agrees
const baseSf = loadSf("baseline.safetensors");
const tsEmb = await embedFingerprint(baseSf, { owner: "TS Test Lab", secret: "ts-cross-lang-key" });
ok(tsEmb.payloadHex.length === 16, "TS embed produced 64-bit payload");
ok(tsEmb.stats.tensorsTouched.length === 3, "3 2-D tensors touched");

const tmpDir = mkdtempSync(join(tmpdir(), "helixsign-fp-"));
try {
  const tmpFile = join(tmpDir, "ts_embedded.safetensors");
  writeFileSync(tmpFile, new Uint8Array(serializeSafetensors(tsEmb.file)));
  const pyOut = execFileSync(
    "python",
    ["-m", "ml.fingerprint.fingerprint", "extract", tmpFile, "ts-cross-lang-key", "TS Test Lab"],
    { cwd: REPO_ROOT, encoding: "utf8" },
  );
  const pyRes = JSON.parse(pyOut.trim());
  ok(pyRes.verdict === "VERIFIED", `Python CLI extract on TS-embedded model = ${pyRes.verdict}`);
  ok(pyRes.macValid === true, "Python CLI MAC valid on TS-embedded model");
  ok(pyRes.payloadHex === tsEmb.payloadHex, "Python CLI payloadHex matches TS embed");
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}

// 4. Wrong secret -> NOT_FOUND
const wrongRes = await extractFingerprint(pyFp, { secret: "wrong-secret", expectedOwner: cc.owner });
ok(wrongRes.verdict === "NOT_FOUND", `wrong secret verdict = ${wrongRes.verdict}`);

if (fails > 0) {
  console.error(`${fails} check(s) failed`);
  process.exit(1);
}
console.log("modelFingerprint.test.ts: all cross-language checks passed");
