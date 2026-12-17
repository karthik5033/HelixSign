/**
 * Tests for keyed QIM coordinate watermarking, blind/aligned extraction,
 * Kabsch superposition, and verify verdicts in lib/meshStego.ts.
 * Run: npm run test:mesh
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseMmcif, parseObj, parsePdb, writeMmcif, writePdb } from "../lib/structureFormats.ts";
import {
  DEFAULT_QIM_DELTA,
  embed,
  kabsch,
  MIN_QIM_DELTA,
  qimExtractBit,
  rmsdAfterSuperposition,
  verify,
  type Point3,
} from "../lib/meshStego.ts";

let fails = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) {
    fails++;
    console.error("FAIL", msg);
  }
};

const __dir = dirname(fileURLToPath(import.meta.url));
const SAMPLES = join(__dir, "..", "public", "samples", "structures");
const crnText = readFileSync(join(SAMPLES, "1CRN.pdb"), "utf8");
const ubqText = readFileSync(join(SAMPLES, "1UBQ.pdb"), "utf8");
const icoText = readFileSync(join(SAMPLES, "icosphere.obj"), "utf8");

const crn = parsePdb(crnText);
const ubq = parsePdb(ubqText);
const ico = parseObj(icoText);

const OWNER = "Acme Bio";
const SECRET = "test-secret-key-01";
const TS = 29430000;

// 1. 1CRN embed bounds + 3-dec survival + determinism + key sensitivity
const res1 = await embed(crn, { owner: OWNER, secret: SECRET, delta: DEFAULT_QIM_DELTA, timestampMin: TS });
ok(
  res1.stats.maxDisplacement <= DEFAULT_QIM_DELTA / 2 + 0.0005,
  `maxDisplacement ${res1.stats.maxDisplacement.toFixed(6)} <= delta/2 + 0.0005`,
);
ok(res1.stats.rmsd < 0.005, `rmsd ${res1.stats.rmsd.toFixed(6)} < 0.005 A`);
ok(res1.stats.carrierCount === 288, `carrierCount ${res1.stats.carrierCount} === 288`);

const reparsedCrn = parsePdb(writePdb(res1.stamped));
let bitMatches = 0;
for (const c of res1.carriers) {
  const atom = reparsedCrn.atoms[c.index];
  if (qimExtractBit(atom.x, atom.y, atom.z, c.direction, c.dither, DEFAULT_QIM_DELTA) === c.bit) {
    bitMatches++;
  }
}
ok(bitMatches === res1.carriers.length, "all carrier bits survive 3-dec PDB rounding");

const res2 = await embed(crn, { owner: OWNER, secret: SECRET, delta: DEFAULT_QIM_DELTA, timestampMin: TS });
ok(writePdb(res1.stamped) === writePdb(res2.stamped), "deterministic output for same key");

const resDiff = await embed(crn, {
  owner: OWNER,
  secret: "different-secret-key-02",
  delta: DEFAULT_QIM_DELTA,
  timestampMin: TS,
});
ok(writePdb(res1.stamped) !== writePdb(resDiff.stamped), "different output for different key");

// 2. Round-trip VERIFIED on 1CRN, 1UBQ, and icosphere
const vCrn = await verify(reparsedCrn, { owner: OWNER, secret: SECRET });
ok(vCrn.verdict === "VERIFIED" && vCrn.mode === "blind", `1CRN blind verify (${vCrn.verdict})`);

const ubqEmb = await embed(ubq, { owner: OWNER, secret: SECRET, timestampMin: TS });
const vUbq = await verify(parsePdb(writePdb(ubqEmb.stamped)), { owner: OWNER, secret: SECRET });
ok(vUbq.verdict === "VERIFIED" && vUbq.mode === "blind", `1UBQ blind verify (${vUbq.verdict})`);

const icoEmb = await embed(ico, { owner: OWNER, secret: SECRET, timestampMin: TS });
const vIco = await verify(icoEmb.stamped, { owner: OWNER, secret: SECRET });
ok(vIco.verdict === "VERIFIED" && vIco.mode === "blind", `icosphere blind verify (${vIco.verdict})`);

// 3. Wrong secret -> NOT_FOUND
const vWrong = await verify(reparsedCrn, { owner: OWNER, secret: "wrong-secret" });
ok(vWrong.verdict === "NOT_FOUND", `wrong secret -> NOT_FOUND (got ${vWrong.verdict})`);

// 4. Kabsch recovers a known rotation + translation within 1e-6
const a = 0.7;
const b = -0.4;
const ca = Math.cos(a), sa = Math.sin(a);
const cb = Math.cos(b), sb = Math.sin(b);
// R = Rz(a) * Rx(b)
const Rtrue: [Point3, Point3, Point3] = [
  [ca, -sa * cb, sa * sb],
  [sa, ca * cb, -ca * sb],
  [0, sb, cb],
];
const Ttrue: Point3 = [12.5, -7.25, 4.1];
const Qpts: Point3[] = crn.atoms.slice(0, 40).map((at) => [at.x, at.y, at.z]);
const Ppts: Point3[] = Qpts.map(([x, y, z]) => [
  Rtrue[0][0] * x + Rtrue[0][1] * y + Rtrue[0][2] * z + Ttrue[0],
  Rtrue[1][0] * x + Rtrue[1][1] * y + Rtrue[1][2] * z + Ttrue[1],
  Rtrue[2][0] * x + Rtrue[2][1] * y + Rtrue[2][2] * z + Ttrue[2],
]);
const supRmsd = rmsdAfterSuperposition(Ppts, Qpts);
ok(supRmsd < 1e-6, `Kabsch superposition RMSD ${supRmsd.toExponential(2)} < 1e-6`);
const kInv = kabsch(Qpts, Ppts);
let maxRotErr = 0;
for (let r = 0; r < 3; r++) {
  for (let c = 0; c < 3; c++) {
    maxRotErr = Math.max(maxRotErr, Math.abs(kInv.rotation[r][c] - Rtrue[r][c]));
  }
}
ok(maxRotErr < 1e-6, `Kabsch rotation recovery error ${maxRotErr.toExponential(2)} < 1e-6`);

// 5. Random rotation + translation -> blind fails, aligned mode VERIFIED
const rotated = parsePdb(writePdb(res1.stamped));
for (const at of rotated.atoms) {
  const x = at.x, y = at.y, z = at.z;
  at.x = Rtrue[0][0] * x + Rtrue[0][1] * y + Rtrue[0][2] * z + Ttrue[0];
  at.y = Rtrue[1][0] * x + Rtrue[1][1] * y + Rtrue[1][2] * z + Ttrue[1];
  at.z = Rtrue[2][0] * x + Rtrue[2][1] * y + Rtrue[2][2] * z + Ttrue[2];
}
const vRotBlind = await verify(rotated, { owner: OWNER, secret: SECRET });
ok(vRotBlind.verdict !== "VERIFIED", `rotated blind fails (got ${vRotBlind.verdict})`);
const vRotAligned = await verify(rotated, { owner: OWNER, secret: SECRET, reference: crn });
ok(
  vRotAligned.verdict === "VERIFIED" && vRotAligned.mode === "aligned",
  `rotated aligned VERIFIED (got ${vRotAligned.verdict})`,
);

// 6. Deleting 10% of atoms -> still VERIFIED (aligned with reference)
const pruned = parsePdb(writePdb(res1.stamped));
pruned.atoms = pruned.atoms.filter((_, idx) => idx % 10 !== 0);
const vPruned = await verify(pruned, { owner: OWNER, secret: SECRET, reference: crn });
ok(
  vPruned.verdict === "VERIFIED" && vPruned.carriersFound < vPruned.carriersExpected,
  `10% deleted atoms VERIFIED (${vPruned.carriersFound}/${vPruned.carriersExpected})`,
);

// 7. Shuffling atom order -> VERIFIED (blind!)
const shuffled = parsePdb(writePdb(res1.stamped));
shuffled.atoms = [...shuffled.atoms].reverse();
const vShuffled = await verify(shuffled, { owner: OWNER, secret: SECRET });
ok(vShuffled.verdict === "VERIFIED", `shuffled atom order VERIFIED (got ${vShuffled.verdict})`);

// 8. PDB -> mmCIF -> parse -> VERIFIED
const cifText = writeMmcif(res1.stamped);
const fromCif = parseMmcif(cifText);
const vCif = await verify(fromCif, { owner: OWNER, secret: SECRET });
ok(vCif.verdict === "VERIFIED", `PDB->mmCIF->parse VERIFIED (got ${vCif.verdict})`);

// 9. Rounding-safety guard: delta values that 3-decimal rounding can corrupt
//    must be rejected at embed time, not silently produce flipped bits.
//    Measured: delta=0.0021 passed the old `delta/4 > 0.0005` guard yet flipped
//    5.9% of bits, because projection error reaches 0.0005*sqrt(3), not 0.0005.
for (const badDelta of [0.0021, 0.003, MIN_QIM_DELTA - 1e-6]) {
  let threw = false;
  try {
    await embed(parsePdb(crnText), { owner: OWNER, secret: SECRET, delta: badDelta });
  } catch {
    threw = true;
  }
  ok(threw, `unsafe delta ${badDelta} rejected by embed`);
}
{
  let threw = false;
  try {
    await embed(parsePdb(crnText), { owner: OWNER, secret: SECRET, delta: 0.004 });
  } catch {
    threw = true;
  }
  ok(!threw, "settings minimum delta 0.004 accepted");
}

if (fails > 0) {
  console.error(`${fails} check(s) failed`);
  process.exit(1);
}
console.log("meshStego.test.ts: all checks passed");
