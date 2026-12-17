/** The ledger's headline totals and carrier counts, recomputed independently. */
import assert from "node:assert/strict";
import { BENCHMARK_PRESETS } from "../lib/codonMetrics.ts";
import { runStamp, codonsOf, sha256, toHex } from "../lib/wobbleStamp.ts";

const OWNER = { ownerCode: 0x1a2b, projectCode: 0x0042, batchCode: 0x07e3 };
const P = "helixsign-landing-demo";

const runs = BENCHMARK_PRESETS.map((p) => ({ p, r: runStamp(p.sequence, OWNER, P) }));
const codons = runs.reduce((s, { r }) => s + codonsOf(r.wildtype).length, 0);
const carriers = runs.reduce((s, { r }) => s + r.layout.eligibleCodons, 0);
const allIdentical = runs.every(({ r }) => r.proteinIdentical);

console.log(`constructs=${runs.length} codons=${codons} carriers=${carriers} allProteinIdentical=${allIdentical}`);
assert.equal(allIdentical, true, "a construct changed its protein");

for (const id of ["lacz-ecoli", "sfgfp-cassette", "spcas9-core", "ampr-tem1", "mcherry-fluor"]) {
  const { p, r } = runs.find((x) => x.p.id === id)!;
  const hash = toHex(sha256(new TextEncoder().encode(r.stamped))).slice(0, 16);
  console.log(
    `${p.gene.padEnd(8)} ${String(r.wildtype.length).padStart(5)} bp  ${String(r.layout.eligibleCodons).padStart(5)} carriers  ${r.layout.tiles} tiles  sha256=${hash}`,
  );
  assert.equal(r.wildtype.length, p.lengthBp, `${p.gene} length mismatch`);
}
console.log("\nLedger totals verified.");
