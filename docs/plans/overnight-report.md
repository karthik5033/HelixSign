# Overnight report — 3D Mesh/Protein Provenance & AI Model Weights Fingerprinting

**Branch:** `feat/mesh-model-provenance` (35 commits ahead of `main`, 87 files, +68,648 lines)
**Nothing pushed, nothing merged to `main`.** Written overnight 17–18 Dec 2026 by Antigravity (P00–P20), reviewed in four passes by Claude.

---

## Read these three first

1. **The weight distortion is the weak number.** Fingerprinting moves the model weights by **13.4% in relative L2** (`relL2Change`). For a scheme described as "minimum-L2" that is large, and a reviewer will go straight at it. Cause is known and measured: 192 projections × 1024 coordinates over 6,464 weights means every weight sits in ~30 projections, so the per-constraint corrections fight each other. **P21** in `.claude/agy-queue.md` replaces the greedy loop with a joint least-squares solve and sweeps the sparsity. Do this before the paper.

2. **The fine-tuning claim is softer than it looks.** "Survives 1000 fine-tuning steps" is true but weak: the attack fine-tunes the converged model on *its own training split* at lr=1e-3, where a converged model barely moves. The honest adversary retrains on shifted data at a high learning rate. **P22** builds that attack. Expect the number to get worse, and that is the point.

3. **A bug was shipped into the QIM guard and is now fixed — check the settings floor.** The rounding-safety guard was wrong by a factor of √3 (detail below). Default 0.006 Å and the settings floor 0.004 Å were both safe, so nothing you ran was broken, but the floor now clears the corrected bound by only 15%. **P26** raises it to 0.005.

---

## Verified state (all re-run at 5:37 AM, these numbers are real)

| Check | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `test:structure` / `mesh` / `model` | pass |
| `test:stego` / `stamp` / `dna` / `pipeline` / `ledger` | pass (8/8 suites) |
| `npm run build` | compiles, 2.9 s |
| `ml/fingerprint/test_fingerprint.py` | pass |

**Mesh/protein:** RMSD 0.00174 Å, max backbone dihedral change 0.423°, no new clashes, no secondary-structure change. Attack matrix 19 rows in 224 ms. Routes prerender static: `/mesh-stego` 32.3 kB, `/model-fingerprint` 20.4 kB.

**Model:** accuracy 96.944% before and after fingerprinting (zero drop), embed converges in 8 iterations, clean verdict VERIFIED.

**Measured embed/verify** (Node; a browser may be up to 2× slower):

| protein | atoms | embed | verify |
|---|---|---|---|
| 1CRN | 327 | 20 ms | 15 ms |
| 1UBQ | 660 | 25 ms | 21 ms |
| 4HHB | 4,779 | 144 ms | 140 ms |

All under the 300 ms budget, so no Web Worker is needed for embedding.

---

## What landed, P00–P20

**All 21 prompts completed.** None skipped, none abandoned. Six extra UI/data commits followed.

| | |
|---|---|
| P00 | Conventions note — `docs/plans/mesh-model-conventions.md` |
| P01 | PDB/mmCIF/OBJ/STL parsers, byte-exact round-trip |
| P02 | Real RCSB structures (17 proteins committed, incl. 1CRN, 1UBQ, 4HHB) + procedural meshes |
| P03 | Keyed QIM embedding |
| P04 | Blind + Kabsch-aligned extraction |
| P05 | Fitness metrics (RMSD, dihedrals, clashes, secondary structure) |
| P06 | Seeded attack suite, 19-row matrix |
| P07 | three.js viewer (instanced, 4 modes) |
| P08–P11 | `/mesh-stego` five tabs, sidebar, products page |
| P12 | numpy safetensors IO + tiny MLP trained on `load_digits` |
| P13 | Spread-spectrum fingerprint, attacks, exported results |
| P14 | TS safetensors parser |
| P15 | TS fingerprint port, cross-checked against Python |
| P16 | In-browser MLP inference + attack matrix |
| P17 | 3D network viewer, tensor heatmaps, margin histogram |
| P18 | `/model-fingerprint` five tabs, sidebar, products page |
| P19 | Two docs articles |
| P20 | Hardening pass |

---

## Bugs found and fixed during review

1. **QIM rounding guard off by √3** (`d0f6663`). The guard required `delta/4 > 0.0005`, the error on *one* coordinate. The decoder reads a projection of all three onto a unit direction, so the bound is `0.0005·√3 ≈ 0.000866`. Deltas in [0.002, 0.00346] passed validation and flipped bits from PDB rounding alone — **5.9% bit flips at delta=0.0021**, measured over 40k random directions. Shipped defaults were unaffected. Guard now derives the bound and exports `MIN_QIM_DELTA = 0.003464`; four regression assertions pin it.

2. **Embed margin loop never terminated early** (`56acbeb`). `b·proj < margin` with no tolerance meant a constraint met *exactly* never counted as met, so the loop ran to its 60-iteration cap taking zero-size steps. It needs 8. Same output, 7.5× less work; the reported `iterations` was meaningless before.

3. **Python tests needed `PYTHONPATH`** (`56acbeb`). They now bootstrap `sys.path`, so "tests pass" is true without knowing the trick.

4. **Accessibility** (`3954adf`). The sidebar marked the active link by colour alone (now `aria-current="page"`); both WebGL canvases were unlabelled divs to a screen reader (now `role="img"` naming the current view mode).

---

## Verified sound (checked by hand, not taken on trust)

- **Cross-language parity is real.** The test extracts Python's fingerprint in TS *and* shells out to the Python CLI to verify a TS-embedded model — both directions asserted. Beyond its own coverage, projections were compared at j = 0, 1, 2, 31, 63, 95, 127, 191 (indices, values, full-vector sums): all identical. HKDF key schedule and payload construction match exactly.
- **Safetensors parser rejected all ten malformed headers** thrown at it (out-of-bounds/negative offsets, end-before-start, overlapping ranges, absurd and oversized header length, shape/byte mismatch, non-JSON, truncated, negative dimension). Now pinned as tests (`f5efbe6`).
- **Kabsch** reflection fix present; rotation recovery asserted to 1e-6.
- **No secrets leak.** Only `margin`, `delta` and the exclude toggles persist to localStorage. Nothing in URLs, nothing logged.
- **Uploads** validate size, format and emptiness inside `try/catch`; no unhandled rejections.
- **three.js disposal** is complete in both viewers: geometries, materials, controls, renderer, listeners, ResizeObserver.
- **Attack results are honest.** Failures are recorded as failures: 50% pruning → TAMPERED, noise ≥ 0.5×std → NOT_FOUND, wrong key → NOT_FOUND at 50% BER.

---

## Stubbed, offline or not built

1. **Fine-tuning rows are computed offline**, not in the browser, and tagged `source: "offline"` in the Robustness Lab.
2. **Uploaded models without a test set** cannot have accuracy measured in-browser; the UI says so.
3. **ONNX is not built** — safetensors only (F32/F16/BF16). Int tensors are listed as unsupported.
4. **Python refuses mixed-dtype checkpoints that TS accepts.** You can fingerprint a quantized model in the browser and then find the Python CLI cannot load it at all. Realistic, since int8 checkpoints are common. **P28**.
5. **`crosscheck.json` only pins projection j=0**, so the committed test would not catch a PRNG regression at higher indices. My manual check does not live in CI. **P27**.
6. **ESLint is not installed**, so `npm run lint` and the build's lint step are skipped. **P25**.
7. **Nothing was verified in a browser.** All figures are from Node and the build. The routes have never been looked at by a human or a headless browser.

---

## Queue state

`.claude/agy-queue.md` holds **P21–P28** unstarted, in priority order: P21 (distortion), P22 (fine-tuning), P26 (delta floor), P27 (parity coverage), P28 (mixed dtypes), P23 (entry points), P24 (perf/a11y, narrowed), P25 (ESLint). Five research-level experiments (R1–R5) were given in chat, not in the file; **R5** (can a classifier detect stamped files without the key?) is the one most likely to find something that changes a claim in the paper.

Antigravity never picked up P21 onward — the queue needs pasting.
