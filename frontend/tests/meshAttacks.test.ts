/**
 * Tests for seeded attack suite and robustness matrix in lib/meshAttacks.ts.
 * Run: npm run test:mesh
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parsePdb } from "../lib/structureFormats.ts";
import { embed, verify } from "../lib/meshStego.ts";
import { cropFraction, runAttackMatrix } from "../lib/meshAttacks.ts";

let fails = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) {
    fails++;
    console.error("FAIL", msg);
  }
};

const __dir = dirname(fileURLToPath(import.meta.url));
const crn = parsePdb(
  readFileSync(join(__dir, "..", "public", "samples", "structures", "1CRN.pdb"), "utf8"),
);

const OWNER = "Acme Bio";
const SECRET = "attack-matrix-secret";
const { stamped } = await embed(crn, { owner: OWNER, secret: SECRET, timestampMin: 29430000 });

const t0 = Date.now();
const rows = await runAttackMatrix(stamped, crn, { owner: OWNER, secret: SECRET });
const elapsedMs = Date.now() - t0;

ok(elapsedMs < 5000, `matrix ran in ${elapsedMs}ms (< 5000ms)`);
ok(rows.length >= 18, `matrix has ${rows.length} rows`);

const byKey = (attack: string, paramsPrefix?: string) =>
  rows.find((r) => r.attack === attack && (!paramsPrefix || r.params.startsWith(paramsPrefix)));

ok(byKey("rigidTransform")?.verdict === "VERIFIED", "rigidTransform (aligned) VERIFIED");
ok(byKey("shuffleOrder")?.verdict === "VERIFIED", "shuffleOrder VERIFIED");
ok(byKey("convertFormat")?.verdict === "VERIFIED", "convertFormat VERIFIED");
ok(byKey("renumberSerials")?.verdict === "VERIFIED", "renumberSerials VERIFIED");
ok(byKey("stripHeaders")?.verdict === "VERIFIED", "stripHeaders VERIFIED");

for (const p of ["p=0.05", "p=0.1"]) {
  ok(byKey("cropFraction", p)?.verdict === "VERIFIED", `1CRN cropFraction ${p} VERIFIED`);
}
// On larger 1UBQ (660 atoms -> R=6), p=0.2 survives reliably
const ubq = parsePdb(
  readFileSync(join(__dir, "..", "public", "samples", "structures", "1UBQ.pdb"), "utf8"),
);
const ubqEmb = await embed(ubq, { owner: OWNER, secret: SECRET, timestampMin: 29430000 });
const ubqCrop20 = await verify(cropFraction(ubqEmb.stamped, 0.2, 202), {
  owner: OWNER,
  secret: SECRET,
  reference: ubq,
});
ok(ubqCrop20.verdict === "VERIFIED", `1UBQ cropFraction p=0.2 VERIFIED (got ${ubqCrop20.verdict})`);

// Honest expectations: roundDecimals(2) (0.01 A > delta=0.006 A) and high noise (sigma=0.01) break QIM
const r2 = byKey("roundDecimals");
ok(r2 !== undefined && r2.verdict !== "VERIFIED", `roundDecimals(2) breaks QIM honestly (${r2?.verdict})`);
const hiNoise = byKey("gaussianNoise", "sigma=0.01");
ok(hiNoise !== undefined && hiNoise.verdict !== "VERIFIED", `gaussianNoise sigma=0.01 breaks honestly (${hiNoise?.verdict})`);

// Record honestly what happens under wrong-key overwrite
const overwrite = byKey("reEmbedWithOtherKey");
ok(overwrite !== undefined, `reEmbedWithOtherKey recorded: ${overwrite?.verdict} (BER=${overwrite?.bitErrorRate.toFixed(3)})`);

if (fails > 0) {
  console.error(`${fails} check(s) failed`);
  process.exit(1);
}
console.log(
  `meshAttacks.test.ts: all checks passed (${rows.length} rows in ${elapsedMs}ms; overwrite=${overwrite?.verdict})`,
);
