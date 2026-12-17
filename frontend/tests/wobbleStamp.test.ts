/**
 * Cross-checks the browser pipeline in lib/wobbleStamp.ts against node's own
 * crypto (SHA-256, HMAC, HKDF) and asserts the stamp/extract round trip.
 * Run: npm run test:stamp
 */
import { createHash, createHmac, hkdfSync } from "node:crypto";
import {
  sha256, hmacSha256, hkdf, rsEncode, rsSyndromes, runStamp, extract, mutateSequence,
  bytesToBits, bitsToBytes, toHex, translate, ECC_MAX_ERRORS,
} from "../lib/wobbleStamp.ts";
import { BENCHMARK_PRESETS } from "../lib/codonMetrics.ts";

let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.error("FAIL", msg); } };
const enc = (s: string) => new TextEncoder().encode(s);

// --- primitives vs node ---
for (const s of ["", "abc", "HelixSign", "x".repeat(200)]) {
  ok(toHex(sha256(enc(s))) === createHash("sha256").update(s).digest("hex"), `sha256("${s.slice(0, 12)}")`);
  ok(
    toHex(hmacSha256(enc("key-material"), enc(s))) ===
      createHmac("sha256", "key-material").update(s).digest("hex"),
    `hmac("${s.slice(0, 12)}")`,
  );
}
ok(
  toHex(hkdf(enc("ikm"), enc("salt"), enc("info"), 32)) ===
    Buffer.from(hkdfSync("sha256", enc("ikm"), enc("salt"), enc("info"), 32)).toString("hex"),
  "hkdf matches node hkdfSync",
);

// --- bit plumbing ---
const probe = Uint8Array.of(0x00, 0x7e, 0xff, 0xa4);
ok(toHex(bitsToBytes(bytesToBits(probe))) === toHex(probe), "bits round trip");

// --- Reed-Solomon ---
const data = Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8);
const codeword = rsEncode(data);
ok(codeword.length === 16 && toHex(codeword.subarray(0, 8)) === toHex(data), "rsEncode is systematic");
ok(rsSyndromes(codeword).every((s) => s === 0), "clean codeword has zero syndromes");
const broken = Uint8Array.from(codeword);
broken[3] ^= 0x5a;
ok(rsSyndromes(broken).some((s) => s !== 0), "corrupted codeword has non-zero syndromes");

// --- full stamp on real constructs ---
const codes = { ownerCode: 0x1a2b, projectCode: 0x0042, batchCode: 0x07e3 };
for (const preset of BENCHMARK_PRESETS.slice(0, 4)) {
  const run = runStamp(preset.sequence, codes, "demo-passphrase");
  ok(run.proteinIdentical, `${preset.gene}: protein unchanged`);
  ok(translate(run.stamped) === preset.wildtypePeptide.replace(/\*$/, "*"), `${preset.gene}: peptide matches preset`);
  ok(run.stamped.length === run.wildtype.length, `${preset.gene}: length unchanged`);
  ok(run.cleanRead.macValid, `${preset.gene}: MAC verifies on a clean read`);
  ok(run.cleanRead.symbolErrors === 0, `${preset.gene}: clean read has no symbol errors`);
  ok(run.layout.tiles >= 1, `${preset.gene}: at least one RS tile fits`);

  // wrong key must not authenticate
  const wrong = extract(run.stamped, run.layout.positions, sha256(enc("other-passphrase")));
  ok(!wrong.macValid, `${preset.gene}: wrong key rejected`);

  // 1% point mutations: the vote across tiles should still land inside the RS bound
  const { mutated } = mutateSequence(run.stamped, 0.01, 99);
  const hit = extract(mutated, run.layout.positions, run.masterKey, run.codeword);
  ok(hit.symbolErrors <= ECC_MAX_ERRORS, `${preset.gene}: 1% mutation stays within t=${ECC_MAX_ERRORS} (got ${hit.symbolErrors})`);

  console.log(
    preset.gene.padEnd(8),
    `carriers ${String(run.layout.eligibleCodons).padStart(4)}`,
    `tiles ${run.layout.tiles}`,
    `edits ${String(run.mutations).padStart(4)}`,
    `GC ${(run.metrics.gcWildtype * 100).toFixed(1)}→${(run.metrics.gcStamped * 100).toFixed(1)}%`,
    `CAI ${run.metrics.caiWildtype.toFixed(3)}→${run.metrics.caiStamped.toFixed(3)}`,
    `1% attack symbol errors ${hit.symbolErrors}`,
  );
}

console.log(fails === 0 ? "wobbleStamp: all checks passed" : `wobbleStamp: ${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
