/** Checks the exact cycle plan PipelineTheatre loops over: every run must be
 *  protein-identical, and recovery must hold while errors stay in the RS bound. */
import assert from "node:assert/strict";
import { BENCHMARK_PRESETS } from "../lib/codonMetrics.ts";
import { runStamp, extract, mutateSequence, unpackPayload, ECC_MAX_ERRORS } from "../lib/wobbleStamp.ts";

const PASSPHRASE = "helixsign-landing-demo";
const OWNERS = [
  { ownerCode: 0x1a2b, projectCode: 0x0042, batchCode: 0x07e3 },
  { ownerCode: 0x2f10, projectCode: 0x00c7, batchCode: 0x0202 },
  { ownerCode: 0x51aa, projectCode: 0x0311, batchCode: 0x2334 },
];
const NOISE = [0, 0.002, 0.005, 0.01, 0.02];
const PRESET_IDS = ["sfgfp-cassette", "mcherry-fluor", "ampr-tem1", "lacz-ecoli"];

for (let cycle = 0; cycle < 20; cycle++) {
  const preset = BENCHMARK_PRESETS.find((p) => p.id === PRESET_IDS[cycle % PRESET_IDS.length]);
  assert.ok(preset, `preset missing for cycle ${cycle}`);
  const owner = OWNERS[cycle % OWNERS.length];
  const rate = NOISE[cycle % NOISE.length];

  const run = runStamp(preset.sequence, owner, PASSPHRASE);
  assert.equal(run.proteinIdentical, true, `protein changed on ${preset.id}`);
  assert.ok(run.layout.eligibleCodons > 0, `no carriers on ${preset.id}`);

  const { mutated, sites } = mutateSequence(run.stamped, rate, 0x5eed + cycle);
  const ex = extract(mutated, run.layout.positions, run.masterKey, run.codeword);
  const decoded = unpackPayload(ex.payload);

  if (ex.withinEccBound) {
    assert.equal(ex.macValid, true, `MAC failed inside bound (${preset.id} @ ${rate})`);
    assert.equal(decoded.ownerCode, owner.ownerCode, `owner mismatch (${preset.id})`);
    assert.equal(decoded.projectCode, owner.projectCode, `project mismatch (${preset.id})`);
    assert.equal(decoded.batchCode, owner.batchCode, `batch mismatch (${preset.id})`);
  }
  if (rate === 0) {
    assert.equal(ex.symbolErrors, 0, `clean read had errors (${preset.id})`);
    assert.equal(ex.withinEccBound, true);
  }
  console.log(
    `cycle ${String(cycle).padStart(2)} ${preset.id.padEnd(15)} rate=${String(rate).padEnd(6)} ` +
      `carriers=${String(run.layout.eligibleCodons).padStart(4)} tiles=${String(run.layout.tiles).padStart(2)} ` +
      `swapped=${String(run.mutations).padStart(4)} noiseSites=${String(sites.length).padStart(3)} ` +
      `symErr=${String(ex.symbolErrors).padStart(2)}/${ECC_MAX_ERRORS} ` +
      `${ex.withinEccBound ? "RECOVERED" : "beyond-bound"} mac=${ex.macValid}`,
  );
}
console.log("\nAll cycle assertions passed.");
