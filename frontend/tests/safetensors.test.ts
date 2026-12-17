/**
 * Tests for frontend/lib/safetensors.ts against real sample safetensors files.
 * Run: npm run test:model
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  bfloat16ToFloat32,
  float16ToFloat32,
  float32ToBfloat16,
  float32ToFloat16,
  parseSafetensors,
  serializeSafetensors,
  setTensorFloat32,
  summarize,
} from "../lib/safetensors.ts";

let fails = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) {
    fails++;
    console.error("FAIL:", msg);
  }
};

const __dir = dirname(fileURLToPath(import.meta.url));
const MODEL_DIR = join(__dir, "..", "public", "samples", "model");

for (const fname of ["baseline.safetensors", "fingerprinted.safetensors"]) {
  const diskBytes = new Uint8Array(readFileSync(join(MODEL_DIR, fname)));
  const diskBuf = diskBytes.buffer.slice(diskBytes.byteOffset, diskBytes.byteOffset + diskBytes.byteLength);
  const parsed = parseSafetensors(diskBuf);
  const reserialized = new Uint8Array(serializeSafetensors(parsed));

  ok(reserialized.byteLength === diskBytes.byteLength, `${fname} byte length identical`);
  let allSame = true;
  for (let i = 0; i < diskBytes.byteLength; i++) {
    if (reserialized[i] !== diskBytes[i]) {
      allSame = false;
      break;
    }
  }
  ok(allSame, `${fname} parse -> serialize is byte-identical`);

  const summary = summarize(parsed);
  ok(summary.length === 6, `${fname} has 6 tensors`);
  ok(summary.every((s) => s.supported && s.std !== null && s.std >= 0), `${fname} summarize stats valid`);
}

// F16 & BF16 round-trip precision
const testVals = new Float32Array([0.0, 1.0, -2.5, 0.12345, -0.0078125]);
for (let i = 0; i < testVals.length; i++) {
  const h = float32ToFloat16(testVals[i]);
  const f16Back = float16ToFloat32(h);
  ok(Math.abs(f16Back - testVals[i]) < 1e-3, `F16 round-trip error within half precision for ${testVals[i]}`);

  const bf = float32ToBfloat16(testVals[i]);
  const bfBack = bfloat16ToFloat32(bf);
  ok(Math.abs(bfBack - testVals[i]) < 2e-2, `BF16 round-trip within bfloat16 precision for ${testVals[i]}`);
}

// Unsupported dtype (I32) listed but marked unsupported, preserved on round-trip
const i32Payload = new Uint8Array(8);
new DataView(i32Payload.buffer).setInt32(0, 42, true);
new DataView(i32Payload.buffer).setInt32(4, -7, true);
const customHdr = JSON.stringify({
  __metadata__: { note: "test" },
  ids: { dtype: "I32", shape: [2], data_offsets: [0, 8] },
});
const hdrBytes = new TextEncoder().encode(customHdr);
const customBuf = new ArrayBuffer(8 + hdrBytes.byteLength + 8);
new DataView(customBuf).setUint32(0, hdrBytes.byteLength, true);
new Uint8Array(customBuf).set(hdrBytes, 8);
new Uint8Array(customBuf).set(i32Payload, 8 + hdrBytes.byteLength);

const parsedCustom = parseSafetensors(customBuf);
ok(parsedCustom.tensors.ids.supported === false, "I32 listed as unsupported");
ok(parsedCustom.metadata.note === "test", "metadata preserved");
const customSummary = summarize(parsedCustom);
ok(customSummary[0].params === 2 && customSummary[0].min === null, "unsupported tensor summarized cleanly");

// setTensorFloat32 updates F32 tensor cleanly
const parsedBase = parseSafetensors(
  readFileSync(join(MODEL_DIR, "baseline.safetensors")).buffer as ArrayBuffer,
);
const fc3b = new Float32Array(parsedBase.tensors["fc3.bias"].data!);
fc3b[0] += 0.25;
setTensorFloat32(parsedBase, "fc3.bias", fc3b);
const reparsed = parseSafetensors(serializeSafetensors(parsedBase));
ok(Math.abs(reparsed.tensors["fc3.bias"].data![0] - fc3b[0]) < 1e-6, "setTensorFloat32 persisted");

// Malformed-header rejection. A parser that accepts any of these reads memory
// outside the declared tensor, so each one must throw rather than return data.
{
  const enc = new TextEncoder();
  const build = (hdrObj: unknown, dataLen: number, hdrLenOverride?: number): ArrayBuffer => {
    const hdr = enc.encode(JSON.stringify(hdrObj));
    const declared = hdrLenOverride === undefined ? hdr.length : hdrLenOverride;
    const buf = new ArrayBuffer(8 + hdr.length + dataLen);
    new DataView(buf).setBigUint64(0, BigInt(declared), true);
    new Uint8Array(buf).set(hdr, 8);
    return buf;
  };
  const f32 = (offsets: number[], shape: number[] = [2, 2]) => ({
    a: { dtype: "F32", shape, data_offsets: offsets },
  });
  const notJson = (() => {
    const b = new ArrayBuffer(16);
    new DataView(b).setBigUint64(0, 8n, true);
    new Uint8Array(b).set(enc.encode("notjson!"), 8);
    return b;
  })();

  const malformed: Array<[string, ArrayBuffer]> = [
    ["offset past end of buffer", build(f32([0, 99999]), 16)],
    ["negative offset", build(f32([-8, 8]), 16)],
    ["end before start", build(f32([16, 0]), 16)],
    [
      "overlapping tensor ranges",
      build(
        {
          a: { dtype: "F32", shape: [2, 2], data_offsets: [0, 16] },
          b: { dtype: "F32", shape: [2, 2], data_offsets: [8, 24] },
        },
        32,
      ),
    ],
    ["absurd declared header length", build(f32([0, 16]), 16, 2 ** 40)],
    ["header length beyond buffer", build(f32([0, 16]), 16, 9999)],
    ["shape inconsistent with byte span", build(f32([0, 16], [9, 9]), 16)],
    ["header is not JSON", notJson],
    ["truncated below 8-byte prefix", new ArrayBuffer(4)],
    ["negative dimension in shape", build(f32([0, 16], [-2, 2]), 16)],
  ];

  for (const [name, buf] of malformed) {
    let threw = false;
    try {
      parseSafetensors(buf);
    } catch {
      threw = true;
    }
    ok(threw, `malformed safetensors rejected: ${name}`);
  }
}

if (fails > 0) {
  console.error(`${fails} check(s) failed`);
  process.exit(1);
}
console.log("safetensors.test.ts: all checks passed");
