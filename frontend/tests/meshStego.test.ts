/**
 * Tests for keyed QIM coordinate watermarking in lib/meshStego.ts.
 * Run: npm run test:mesh
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parsePdb, writePdb } from "../lib/structureFormats.ts";
import { DEFAULT_QIM_DELTA, embed, qimExtractBit } from "../lib/meshStego.ts";

let fails = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) {
    fails++;
    console.error("FAIL", msg);
  }
};

const __dir = dirname(fileURLToPath(import.meta.url));
const crnText = readFileSync(join(__dir, "..", "public", "samples", "structures", "1CRN.pdb"), "utf8");
const crn = parsePdb(crnText);

const res1 = await embed(crn, {
  owner: "Acme Bio",
  secret: "test-secret-key-01",
  delta: DEFAULT_QIM_DELTA,
  timestampMin: 29430000,
});

ok(
  res1.stats.maxDisplacement <= DEFAULT_QIM_DELTA / 2 + 0.0005,
  `maxDisplacement ${res1.stats.maxDisplacement.toFixed(6)} <= delta/2 + 0.0005`,
);
ok(res1.stats.rmsd < 0.005, `rmsd ${res1.stats.rmsd.toFixed(6)} < 0.005 A`);
ok(res1.stats.carrierCount === 288, `carrierCount ${res1.stats.carrierCount} === 288 (96 * 3)`);
ok(res1.payload.length === 12, "payload is 12 bytes (96 bits)");

// Verify every embedded carrier bit survives 3-decimal PDB rounding
const reparsed = parsePdb(writePdb(res1.stamped));
let bitMatches = 0;
for (const c of res1.carriers) {
  const atom = reparsed.atoms[c.index];
  const bit = qimExtractBit(atom.x, atom.y, atom.z, c.direction, c.dither, DEFAULT_QIM_DELTA);
  if (bit === c.bit) bitMatches++;
}
ok(bitMatches === res1.carriers.length, `all ${res1.carriers.length} carrier bits survive 3-dec rounding (${bitMatches})`);

// Determinism: same key -> identical output
const res2 = await embed(crn, {
  owner: "Acme Bio",
  secret: "test-secret-key-01",
  delta: DEFAULT_QIM_DELTA,
  timestampMin: 29430000,
});
ok(writePdb(res1.stamped) === writePdb(res2.stamped), "deterministic output for same key");

// Key sensitivity: different key -> different output
const resDiff = await embed(crn, {
  owner: "Acme Bio",
  secret: "different-secret-key-02",
  delta: DEFAULT_QIM_DELTA,
  timestampMin: 29430000,
});
ok(writePdb(res1.stamped) !== writePdb(resDiff.stamped), "different output for different key");

if (fails > 0) {
  console.error(`${fails} check(s) failed`);
  process.exit(1);
}
console.log(
  `meshStego.test.ts: all checks passed (maxDisp=${res1.stats.maxDisplacement.toFixed(4)}A, rmsd=${res1.stats.rmsd.toFixed(5)}A)`,
);
