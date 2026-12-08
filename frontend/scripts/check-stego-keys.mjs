// Self-check: the browser key mirror (components/simulation/stegoKeys.ts) must reproduce the backend core.
// Run from frontend/: node --experimental-strip-types scripts/check-stego-keys.mjs
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const K = await import("../components/simulation/stegoKeys.ts");
const { SIM } = await import("../components/simulation/simulationData.ts");
const gfp = readFileSync(new URL("../lib/codonMetrics.ts", import.meta.url), "utf8").split('id: "sfgfp-cassette"')[1];
const seq = gfp.match(/sequence: "([ACGT]+)"/)[1];
const pep = gfp.match(/wildtypePeptide: "([A-Z*]+)"/)[1];
const eligible = [...SIM.eligibility].flatMap((c, i) => (c === "1" ? [i] : []));

const positions = await K.carrierPositions(await K.masterKeyFrom(K.DEMO_KEY), eligible, seq.length);
assert.deepEqual(positions, [...SIM.positions], "carrier order differs from buildCarrierLayout");
const stamped = K.stampSequence(seq, pep, positions, SIM.bits);
assert.equal(createHash("sha256").update(stamped).digest("hex"), SIM.stampedHash, "stamped sequence differs from embedCodeword");

const own = await K.attemptDecode(K.DEMO_KEY, stamped, eligible, SIM.positions);
assert.deepEqual(own.codes, [SIM.codes.ownerCode, SIM.codes.projectCode, SIM.codes.batchCode]);
assert.ok(own.macValid, "owner key must verify");
const other = await K.attemptDecode("my-best-guess", stamped, eligible, SIM.positions);
assert.ok(!other.macValid, "a wrong key must not verify");
console.log("stegoKeys matches the backend core: positions, stamped hash, MAC; wrong key rejected.");
