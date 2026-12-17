# Overnight Build & Hardening Report (`feat/mesh-model-provenance`)

Branch: `feat/mesh-model-provenance` (no commits to `main`, no pushes, no new npm or Python dependencies added).

---

## 1. Task Status (P01–P19)

| Step | Scope | Commit | Status | Notes |
|---|---|---|---|---|
| P01 | Conventions note (`docs/plans/mesh-model-conventions.md`) | `1d8fae8` | Done | Documented `?tab=`, `AppSidebar`, `three@0.187`, UI kit, and test runner conventions. |
| P02 | PDB / mmCIF / OBJ / ASCII-STL parsers & writers (`structureFormats.ts`) | `eb31d1f` | Done | Fixed-column PDB round-trip, `_atom_site` mmCIF, `atomKey()`, `detectFormat()`. |
| P03 | Real RCSB samples (`1CRN.pdb`, `1UBQ.pdb`, `4HHB.pdb`, `1UBQ.cif`) + procedural meshes (`icosphere.obj`, `torus.stl`) | `daf3fd3` | Done | Generated meshes via `frontend/scripts/gen-sample-meshes.mjs`. |
| P04 | Keyed QIM coordinate embedding (`meshStego.ts`) | `e2046d5` | Done | HKDF-SHA256, 96-bit payload, R-fold repetition, `Δ = 0.006 Å`, excludes `H` & `HOH`. |
| P05 | Blind & Kabsch-aligned extraction (`meshStego.ts`) | `d3fb6b2` | Done | `kabsch()` 3×3 Jacobi SVD + reflection fix; `VERIFIED` / `TAMPERED` / `NOT_FOUND`. |
| P06 | Structural & mesh fitness metrics (`structureFitness.ts`) | `9f56a07` | Done | RMSD, covalent bond deltas, φ/ψ dihedrals, clashes, DSSP-lite; optimized to O(N) spatial grid in P19. |
| P07 | Seeded attack suite & matrix (`meshAttacks.ts`) | `85d2684` | Done | 19-row matrix including noise & crop sweeps; honest failures on `roundDecimals(2)` and `σ=0.01 Å`. |
| P08 | Three.js `StructureViewer.tsx` | `f94152c` | Done | Instanced spheres/bonds + `CatmullRomCurve3` backbone, `ResizeObserver`, full disposal. |
| P09 | `/mesh-stego` route + Embed tab | `de4b27f` | Done | Upload/sample, owner/secret, 3D viewer, fitness `MetricCard`s, stamped file + JSON certificate download. |
| P10 | `/mesh-stego` Extract & Verify tab | `1acfe9d` | Done | `Run decoder`, illustration notice, alignment diagnostics, 96-bit confidence/erasure grid. |
| P11 | `/mesh-stego` Attack Lab & Fitness tab (`MeshAnalysisTab.tsx`) | `7616f3c` | Done | Sortable table, noise/crop SVG charts, overlay viewer + `Send to Extract`, Ramachandran & bond histogram. |
| P12 | `/mesh-stego` Architecture/Settings tabs, `AppSidebar`, `products/page.tsx` | `9a9a501` | Done | Persisted QIM settings (`localStorage`), `MESH_NAV_ITEMS`, live `/products` card. |
| P13 | Python `ml/fingerprint/` safetensors IO + NumPy Digits MLP (`train_tiny.py`) | `2a924b5` | Done | Hand-rolled F32/F16/BF16 safetensors IO; `64→64→32→10` MLP at `96.94%` test accuracy. |
| P14 | Spread-spectrum weight fingerprint, attacks & exported results (`fingerprint.py`, `attacks.py`, `run_experiments.py`) | `3c9f54d` | Done | Exported `< 200 KB` bundle to `frontend/public/samples/model/` including `crosscheck.json`. |
| P15 | TypeScript safetensors parser/writer (`safetensors.ts`) | `62d93c5` | Done | ≤ 200 MB check, F32/F16/BF16 conversions, `I8/I32/I64/U8` listed unsupported, byte-identical round-trip. |
| P16 | TypeScript fingerprint port + Python CLI cross-check (`modelFingerprint.ts`) | `cd547c7` | Done | Bit-exact parity with Python `crosscheck.json` and live Python CLI verification. |
| P17 | In-browser MLP inference & attack matrix (`mlpInference.ts`, `modelAttacks.ts`) | `fcf2017` | Done | Exact accuracy match to Python `results.json`; offline fine-tune rows surfaced honestly. |
| P18 | Model fingerprint visual components (`NetworkViewer3D`, `TensorHeatmap`, `MarginHistogram`, `LayerTable`) | `d5d3047` | Done | Three.js layered MLP + edge raycast tooltip, canvas weight/delta heatmaps, SVG margin histogram. |
| P19 | `/model-fingerprint` route, sidebar, `/products`, docs articles, & hardening pass | `78a0a43`, `9fa2704`, this commit | Done | All 5 tabs, 2 grounded `/docs` articles, 4HHB spatial-grid optimization, `aria-label` fixes. |

---

## 2. Observed Test & Build Results (After Final Edits)

- **TypeScript (`cd frontend && npx tsc --noEmit`):** Exit code `0` (clean).
- **Production Build (`cd frontend && npm run build`):** Exit code `0`, `30/30` static/app routes generated (`/mesh-stego` 32.2 kB, `/model-fingerprint` 20.4 kB). Note: `next build` reports `ESLint must be installed in order to run during builds: npm install --save-dev eslint`.
- **Frontend Test Scripts (`cd frontend`):**
  - `npm run test:stego`: passed (16/16 checks).
  - `npm run test:stamp`: passed (`lacZ`, `sfGFP`, `SpCas9`, `bla`).
  - `npm run test:dna`: passed (`human`, `ecoli`, `yeast`, `plasmodium`, `strepto`).
  - `npm run test:pipeline`: passed (all 20 cycles).
  - `npm run test:ledger`: passed.
  - `npm run test:structure`: passed (PDB/mmCIF/OBJ/STL round-trips + all 6 sample files).
  - `npm run test:mesh`: passed (`meshStego.test.ts`, `structureFitness.test.ts`, `meshAttacks.test.ts` — `1CRN` `rmsdAll=0.00174 Å`, `phiPsiMax=0.423°`).
  - `npm run test:model`: passed (`safetensors.test.ts`, `modelFingerprint.test.ts` cross-checked against Python, `modelAttacks.test.ts` 16 rows in `2906 ms`).
- **4HHB Performance (`4,779` atoms):** `embed` = `303 ms`, `compare()` = `45 ms` (reduced from `784 ms` by switching bond/clash detection in `structureFitness.ts` to a `2.5 Å` spatial hash grid).
- **Python ML Tests (`python -m pytest ml/fingerprint/test_fingerprint.py -v`):** `4 passed in 3.63s` (safetensors round-trip, BF16 conversion, seed reproducibility, embed/extract + wrong key).

---

## 3. Known Limits & Explicit Stubs / Offline Items

1. **Fine-tuning in `/model-fingerprint`:** Fine-tuning is **not** executed in the browser. The 50/200/1000-step Adam fine-tuning rows in Robustness Lab are loaded from `frontend/public/samples/model/results.json` (generated offline by `ml/fingerprint/run_experiments.py`) and explicitly tagged `source: "offline"`.
2. **Uploaded `.safetensors` models:** For user-uploaded checkpoints without a bundled test set, `/model-fingerprint` states plainly that accuracy cannot be measured in the browser.
3. **ONNX support:** Planned only — `.safetensors` (`F32`, `F16`, `BF16`) is implemented; `I8/I32/I64/U8` tensors are listed as unsupported; ONNX is not built.
4. **3D QIM Limits:** Blind mode requires an unrotated coordinate frame (arbitrary rigid transforms require aligned mode with the original reference). Rounding coordinates to 2 decimals (`0.01 Å`), heavy noise (`σ ≥ 0.01 Å`), or molecular dynamics / structural re-refinement erases the `0.006 Å` lattice.
5. **Model Fingerprinting Limits:** White-box only (requires weight file access). Heavy full-network retraining or knowledge distillation into a new student architecture can remove weight-space projections.
6. **ESLint:** Not installed in `frontend/devDependencies` (`npm run lint` / build lint step is skipped).

---

## 4. Open Questions for Review

1. Should we install `eslint` + `eslint-config-next` in `frontend/devDependencies` in a follow-up commit so `npm run lint` runs during CI/builds?
2. For very large cryo-EM structures (`> 50,000` atoms), `embed()` (`~303 ms` on 4,779-atom `4HHB`) could be offloaded to a Web Worker if needed — keep synchronous for now or move to a Worker?
3. Ready to review and merge `feat/mesh-model-provenance` into `main` when approved.

## Review pass 2 (4:15 AM, Claude)

- Mesh side P01-P11 all landed; `test:structure` and `test:mesh` pass (RMSD 0.00174 A, phi/psi max 0.423 deg, 19 attack rows in 230 ms, overwrite correctly NOT_FOUND). Kabsch reflection fix is present and rotation recovery is genuinely asserted to 1e-6.
- Fixed a real bug in `frontend/lib/meshStego.ts` (commit d0f6663): the QIM rounding guard required `delta/4 > 0.0005`, but the decoder projects three rounded coordinates onto a unit direction, so the error bound is `0.0005*sqrt(3) ~ 0.000866`. Deltas in [0.002, 0.00346] passed validation and flipped bits from rounding alone (5.9% at delta=0.0021, measured over 40k random directions). Default 0.006 and the settings floor 0.004 were already safe, so no shipped configuration was affected.
- Not covered by this pass: `npm run build`, any browser check of /mesh-stego, and the settings floor of 0.004 which now clears the corrected bound by only 15%.

## Review pass 3 (4:33 AM, Claude)

- Model side P12-P18 all landed; ml tests and `test:model` pass. The cross-language test is genuine, not a stub: it extracts Python's fingerprint in TS and also shells out to the Python CLI to verify a TS-embedded model, both directions asserted.
- Verified by hand beyond the test's own coverage: projections match Python at j = 0, 1, 2, 31, 63, 95, 127, 191 (indices, values and full-vector sums), and the HKDF key schedule and payload construction are identical. The committed crosscheck.json only pins j = 0, so P27 is queued to widen it.
- `frontend/lib/safetensors.ts` rejected all ten malformed headers thrown at it (out-of-bounds and negative offsets, end before start, overlapping ranges, absurd and oversized header length, shape/byte-span mismatch, non-JSON, truncated, negative dimension); those cases are now pinned in commit f5efbe6. Open gap: Python refuses mixed-dtype checkpoints that TS accepts (P28).

## Review pass 4 (5:00 AM, Claude)

- Whole branch is green: `tsc` clean, all eight `test:*` suites pass (structure, mesh, model, stego, stamp, dna, pipeline, ledger), `npm run build` compiles, and the ml tests pass. /mesh-stego (32.3 kB) and /model-fingerprint (20.4 kB) both prerender as static.
- Code review of the two new routes found them in better shape than expected: no secret reaches localStorage or a URL (only margin, delta and the exclude toggles persist), upload validates size/format/emptiness inside try/catch so there is no unhandled rejection, no icon-only button lacks an aria-label, and both three.js viewers dispose geometries, materials, controls and the renderer on unmount. Fixed two real gaps in commit 3954adf: the sidebar signalled the active link by colour alone (now `aria-current="page"`) and both WebGL canvases were unlabelled divs to a screen reader (now `role="img"` with the current view mode).
- Measured embed/verify: 1CRN 20/15 ms, 1UBQ 25/21 ms, 4HHB 144/140 ms — all under the 300 ms budget, so the Web Worker suggested in P24 is not needed and that prompt has been narrowed. Not measured: the 19-attack matrix on 4HHB, which may block for seconds.
