/**
 * Tests for structural & geometric fitness metrics in lib/structureFitness.ts.
 * Run: npm run test:mesh
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseObj, parsePdb } from "../lib/structureFormats.ts";
import { embed } from "../lib/meshStego.ts";
import { compare, fitnessVerdict } from "../lib/structureFitness.ts";

let fails = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) {
    fails++;
    console.error("FAIL", msg);
  }
};

const __dir = dirname(fileURLToPath(import.meta.url));
const SAMPLES = join(__dir, "..", "public", "samples", "structures");
const crn = parsePdb(readFileSync(join(SAMPLES, "1CRN.pdb"), "utf8"));
const ico = parseObj(readFileSync(join(SAMPLES, "icosphere.obj"), "utf8"));

// 1. Identical structures give exact zeros
const selfMetrics = compare(crn, crn);
ok(selfMetrics.rmsdAll === 0, "identical rmsdAll === 0");
ok(selfMetrics.rmsdCA === 0, "identical rmsdCA === 0");
ok(selfMetrics.maxDisplacement === 0, "identical maxDisplacement === 0");
ok(selfMetrics.bondLengthMaxDelta === 0, "identical bondLengthMaxDelta === 0");
ok(selfMetrics.phiPsiMaxDeltaDeg === 0, "identical phiPsiMaxDeltaDeg === 0");
ok(selfMetrics.secondaryStructureChanged === 0, "identical SS unchanged");
ok(selfMetrics.clashCountBefore === selfMetrics.clashCountAfter, "identical clashes equal");

// 2. Stamped 1CRN fitness
const crnEmb = await embed(crn, {
  owner: "Acme Bio",
  secret: "fitness-test-key",
  timestampMin: 29430000,
});
const fitCrn = compare(crn, crnEmb.stamped);
ok(fitCrn.rmsdAll < 0.005, `stamped 1CRN rmsdAll ${fitCrn.rmsdAll.toFixed(5)} < 0.005 A`);
ok(fitCrn.phiPsiMaxDeltaDeg < 0.5, `stamped 1CRN phi/psi delta ${fitCrn.phiPsiMaxDeltaDeg.toFixed(3)} < 0.5 deg`);
ok(fitCrn.secondaryStructureChanged === 0, "stamped 1CRN no SS change");
ok(fitCrn.clashCountAfter <= fitCrn.clashCountBefore, "stamped 1CRN no new clashes");
const verdictCrn = fitnessVerdict(fitCrn);
ok(verdictCrn.pass, `1CRN fitness verdict pass (${verdictCrn.summary})`);

// 3. Stamped icosphere mesh fitness
const icoEmb = await embed(ico, {
  owner: "Acme Bio",
  secret: "fitness-test-key",
  timestampMin: 29430000,
});
const fitIco = compare(ico, icoEmb.stamped);
ok(fitIco.vertexRmsd < 0.005, `icosphere vertexRmsd ${fitIco.vertexRmsd.toFixed(5)} < 0.005`);
ok(Math.abs(fitIco.volumeAfter - fitIco.volumeBefore) < 0.01, "icosphere volume preserved");
ok(fitnessVerdict(fitIco).pass, "icosphere fitness verdict pass");

if (fails > 0) {
  console.error(`${fails} check(s) failed`);
  process.exit(1);
}
console.log(
  `structureFitness.test.ts: all checks passed (rmsd=${fitCrn.rmsdAll.toFixed(5)}A, phiPsiMax=${fitCrn.phiPsiMaxDeltaDeg.toFixed(3)}deg)`,
);
