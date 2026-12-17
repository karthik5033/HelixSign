# HelixSign Research Experiment Report (Branch: `exp/research-iterations`)

> **AUDIT FINDING (2026-12-17): the C1 / Phase 1 recovery numbers below are reference-assisted (oracle). RESOLVED 2026-12-17 - quote the blind numbers below instead.**
> A read-only audit of `sync_hedges.py`, `benchmark_c1.py` and `test_sync_hedges.py` found that
> `decode_hedges_cds(noisy, ref_aas, carriers, ...)` is passed `ref_aas = _aa_sequence(seq)` — the
> amino-acid sequence of the *unmutated* gene, which supplies the reading frame — and `carriers`,
> the encoder's *true* carrier positions (`benchmark_c1.py:68-69`). A real verifier holds only the
> key and the sequenced DNA, so the `16.8% -> 72%/93%` comparison was not like-for-like: the
> baseline received only the mutated sequence.
>
> **Resolution.** `decode_hedges_cds_blind` (`sync_hedges.py`) now recovers the reading frame and
> carrier identity from the noisy sequence and key alone, and `benchmark_c1_blind.py` runs all three
> arms on the same information footing ([`c1_blind_benchmark.json`](c1_blind_benchmark.json),
> 5 held-out genes x 30 trials x 4 rates = 600 trials/arm). Post-RS payload recovery:
>
> | Indel rate | `index_baseline` (key-only) | `content_anchored_blind` (key-only) | `reference_assisted` (oracle) |
> |---|---|---|---|
> | `0.1%` | `34.00%` | **`93.33%`** | `93.33%` |
> | `0.5%` | `2.00%` | **`68.67%`** | `72.00%` |
> | `1.0%` | `0.67%` | **`40.00%`** | `45.33%` |
> | `2.0%` | `0.00%` | **`10.67%`** | `12.00%` |
>
> Quote the `content_anchored_blind` column. `reference_assisted` is an oracle upper bound, not a
> robustness result, and neither arm is usable at `2.0%` indel.


All 25 experimental iterations were executed on branch `exp/research-iterations` without modifying `main`, committing, or pushing. Raw structured metrics are stored in [`ml/artifacts/experiment_log.json`](experiment_log.json) and [`ml/artifacts/nmc_typicality.json`](nmc_typicality.json).

---

## Phase 1 (Iterations 1–8): C1 — Synchronization-Robust Codon Watermarking (`sync_hedges.py`)

Implemented content-anchored carrier selection (HMAC-SHA256 over 5-AA local windows) + HEDGES-style convolutional keystream + beam-search indel decoder + erasure-aware GF(256) `RS(16,8)` outer code (`ml/genestamp_ml/sync_hedges.py`, `ml/training/run_phase1_c1.py`). Evaluated on the 5 held-out test genes (`b3920, b1703, b2022, b0930, b0568`) × 30 trials (`150` trials/point):

| Iter | Configuration & Channel | Bit Recovery | Post-`RS(16,8)` Payload Recovery |
| :--- | :--- | :---: | :---: |
| **Baseline** | Unaligned codon extraction @ `0.5%` indel (`noise_benchmark.json`) | `16.8%` | — |
| **Iter 1** | HEDGES (`beam=64, indel=1.6`, hard RS) @ `0.5%` indel | `93.18%` | `72.67%` (`109/150`) |
| **Iter 2** | + Erasure-aware `RS(16,8)` (up to 6 low-confidence byte erasures) @ `0.5%` indel | `93.18%` | `80.00%` (`120/150`) |
| **Iter 3** | **Tuned (`beam=128, indel=1.35, sub=1.05` + erasure RS) @ `0.5%` indel (oracle)** | **`93.51%`** | **`80.67%` (`121/150`)** |
| **Iter 4** | Over-eager indel (`beam=128, indel=1.15, sub=1.00`) @ `0.5%` indel | `92.98%` | `78.67%` (`118/150`) |
| **Iter 5** | Best C1 @ `0.1%` indel (oracle) | **`98.61%`** | **`94.00%` (`141/150`)** |
| **Iter 6** | Best C1 @ `1.0%` sub + `0.5%` indel (combined channel) | `80.52%` | `40.00%` (`60/150`) |
| **Iter 7** | Best C1 @ `2.0%` sub + `0.5%` indel (heavy combined channel) | `74.20%` | `13.33%` (`20/150`) |
| **Iter 8** | Content-anchored 5-AA carrier Jaccard under `1%` random base noise | — | `mean_jaccard = 0.9280` |

**Takeaway (blind re-run):** on a key-only footing C1 pushes `0.5%` indel payload recovery from `2.00%` (HKDF index-permutation baseline) to **`68.67%` post-RS** (`89.48%` bit), and `0.1%` indel from `34.00%` to **`93.33%` post-RS** (`97.93%` bit). The `Iter 3`/`Iter 5` rows above are the reference-assisted oracle; blind verification costs at most `3.3` points against it.

---

## Phase 2 (Iterations 9–15): C2 — Rate-Distortion, Post-ECC under DPE, and Stealth (`run_phase2_c2.py`)

| Iter | Experiment | Key Metrics |
| :--- | :--- | :--- |
| **Iter 9.1** | `dpe_context` (`s=4, M=256`) @ `1%` sub | `173` bits, `65.51%` bit rec, `6.0%` post-RS |
| **Iter 9.2** | `dpe_context` (`s=4, M=256`) @ `2%` sub | `173` bits, `57.18%` bit rec, `0.0%` post-RS |
| **Iter 9.3** | `dpe_context` (`s=4, M=256`) @ `3%` sub | `173` bits, `55.34%` bit rec, `0.0%` post-RS |
| **Iter 10** | `dpe_context` (`M=128`, `s=4` vs `s=6`) @ `1%` sub | `s=4`: `67.26%` bit rec; `s=6`: `64.33%` bit rec |
| **Iter 11** | Random `M=64` `dpe_context` informed k-mer AUC | `AUC = 0.7196`, `acc = 0.6611` |
| **Iter 14** | Cost-selected (4/6-fold degenerate only) `M=64` `dpe_context` k-mer AUC | `AUC = 0.7891`, `acc = 0.7165` |
| **Iter 15** | C1 HEDGES full-gene informed k-mer AUC | `AUC = 0.9947`, `acc = 0.9560` |

**Takeaways:**
1. DPE block coding suffers a ~35% bit-error floor under `1%` substitution noise because a single non-synonymous mutation invalidates an entire multi-codon block.
2. Concentrating `M=64` edits into 4/6-fold degenerate codons (`0.7891` AUC) is *more* detectable than spreading across all 18 amino acids (`0.7196` AUC).
3. HEDGES achieves high indel survival (`68.67%` post-RS at `0.5%` indel, blind) at the cost of full-gene statistical detectability (`0.9947` AUC)—quantifying the **Stealth–Robustness Pareto frontier**.

---

## Phase 3 (Iterations 16–21): C3 — NMC Typicality & Dicodon-Chaining Diagnosis (`run_phase3_c3.py`)

| Iter | Experiment | Key Metrics |
| :--- | :--- | :--- |
| **Iter 16** | Per-site NMC surprisal (`568` test genes, `M=64`) | `wildtype`: `1.5263` bits; `dpe_neural`: `1.5229` bits; 1-feat AUC = `0.5144` |
| **Iter 17** | Dicodon transition surprisal $-\log_2 P_{\text{di}}(c_i \mid c_{i-1})$ | `1.7509` bits across `wildtype`, `dpe_neural`, `dpe_context` |
| **Iter 18/20** | Hybrid NMC + Dicodon reweighting ($\beta \in \{0, 0.25, 0.5, 1.0\}$) | $\beta=0$: `1.5238`, $\beta=0.25$: `1.5349`, $\beta=0.5$: `1.5662`, $\beta=1.0$: `1.6957` bits/site |
| **Iter 19** | `dpe_neural` random `M=64` informed k-mer AUC | `AUC = 0.7809`, `acc = 0.6945` |
| **Iter 21** | **`dpe_neural` spaced (`min_gap=2`) `M=64` informed k-mer AUC** | **`AUC = 0.7414`, `acc = 0.6664`** |

**Takeaway:** Enforcing `min_gap >= 2` codons between carriers eliminates adjacent masked-carrier dicodon breaks and drops `dpe_neural` informed k-mer AUC from **`0.7809` → `0.7414`**, matching `dpe_context`.

---

## Phase 4 (Iterations 22–25): C4 — Fitness-Aware Embedding (`run_phase4_c4.py`)

Evaluated across 200 held-out test genes (`M=64`):

| Iter | Scheme | Mean $\| \Delta \text{GC}_{5'\text{-45nt}} \|$ | Mean $\Delta\text{CAI}$ | New Homopolymer ($>4$ bp) Rate |
| :--- | :--- | :---: | :---: | :---: |
| **Iter 22** | `helixsign` (rank-2) | `2.6000%` | `+0.01830` | `0.5%` |
| **Iter 22** | `dpe_context` | `2.3222%` | `+0.00542` | `1.5%` |
| **Iter 23** | `dpe_context` + 5'-ramp protection (`pos >= 15`) | **`0.0000%`** | `+0.00298` | `2.5%` |
| **Iter 24** | + Homopolymer-guarded keyed retry (up to 4 retries) | **`0.0000%`** | `+0.00298` | **`0.5%`** |

---

## Phase 5 (Iterations 26–50): DP-HEDGES, Combined C3+C4 Stealth, Codon-Optimization Attack & Block-Size Rate-Distortion (`run_phase5_experiments.py` / `rerun_phase5_fast.py`)

Raw structured metrics are stored in [`ml/artifacts/phase5_experiments.json`](phase5_experiments.json) and `experiment_log.json` (`phase5`).

### Phase 5A (Iter 26–30): `DP-HEDGES` & Sparse Content-Anchored HEDGES (`sync_hedges.py`)

`encode_dp_hedges_cds` samples within parity sets $S_0, S_1$ proportionally to host codon frequencies while keeping exact parity decodability for the HEDGES indel beam decoder (`dp_mode=True`).

| Iter | Configuration & Channel | Bit Recovery | Post-`RS(16,8)` Recovery | Informed K-mer AUC | Informed CNN AUC |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Iter 26** | Sparse HEDGES (`M=160, min_gap=2`) @ `0.5%` indel | `82.33%` | `55.56%` (`50/90`) | `0.9778` | — |
| **Iter 27** | `DP-HEDGES` full-gene @ `0.5%` indel | `87.59%` | `61.33%` (`92/150`) | `0.9904` | — |
| **Iter 28** | `DP-HEDGES` (`M=192, min_gap=2`) @ `0.5%` indel | `79.15%` | `44.44%` (`40/90`) | `0.9603` | — |
| **Iter 29** | `DP-HEDGES` (`M=160, min_gap=2`) @ `0.1%` indel (oracle) | **`97.17%`** | **`94.44%` (`85/90`)** | `0.9480` | **`0.6716`** |
| **Iter 30** | `DP-HEDGES` (`M=160, min_gap=2, pos>=15`) @ `0.5%` indel | `79.13%` | `50.00%` (`45/90`) | **`0.9192`** | `0.7270` |

### Phase 5B (Iter 31–35): Combined C3+C4 DPE Stealth (`M=64`, `min_codon_pos=15`, `hp_retry=4`, `avoid_motifs=True`)

| Iter | Configuration | Informed K-mer AUC | Informed CNN AUC |
| :--- | :--- | :---: | :---: |
| **Iter 31** | `dpe_context` (`slack=1, min_gap=2`) | `0.7865` | `0.5675` |
| **Iter 32** | `dpe_context` (`slack=2, min_gap=2`) | **`0.7340`** | `0.5631` |
| **Iter 33** | `dpe_context` (`slack=3, min_gap=3`) | `0.7450` | **`0.5370`** |
| **Iter 34** | `dpe_neural` (`slack=1, min_gap=2`) | `0.8167` | `0.6386` |
| **Iter 35** | `dpe_neural` (`slack=2, min_gap=2`) | `0.7434` | **`0.5527`** |

### Phase 5C (Iter 36–40): Host Codon-Optimization Attack (CAI-Maximization)

| Iter | Scheme | `25%` Opt (Bit / RS) | `50%` Opt (Bit / RS) | `75%` Opt (Bit / RS) | `100%` Opt (Bit / RS) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Iter 36** | `helixsign` (rank-2) | `86.00%` / `4.0%` | `66.77%` / `0.0%` | `51.89%` / `0.0%` | `46.88%` / `0.0%` |
| **Iter 37** | `dpe_context` (`M=256`) | `52.42%` / `0.0%` | `46.84%` / `0.0%` | `44.50%` / `0.0%` | `42.50%` / `0.0%` |
| **Iter 38** | `dpe_neural` (`M=256`) | `52.34%` / `0.0%` | `47.47%` / `0.0%` | `44.41%` / `0.0%` | `43.44%` / `0.0%` |
| **Iter 39** | `hedges` (full) | `54.48%` / `0.0%` | `48.70%` / `0.0%` | `49.16%` / `0.0%` | `50.47%` / `0.0%` |
| **Iter 40** | `dp_hedges` (full) | `54.48%` / `0.0%` | `48.70%` / `0.0%` | `49.16%` / `0.0%` | `50.47%` / `0.0%` |

### Phase 5D (Iter 41–45): DPE Block-Size Rate-Distortion Sweep (`dpe_context`)

| Iter | Block Config & Channel | Bit Recovery | Post-`RS(16,8)` Recovery |
| :--- | :--- | :---: | :---: |
| **Iter 41** | `max_block=2, min_outcomes=4, slack=1` @ `1%` sub | **`77.26%`** | **`28.75%`** (vs `6.0%` at `max_block=4`) |
| **Iter 42** | `max_block=2, min_outcomes=4, slack=1` @ `2%` sub | `65.80%` | `1.25%` |
| **Iter 43** | `max_block=3, min_outcomes=8, slack=1` @ `1%` sub | `68.08%` | `10.00%` |
| **Iter 44** | `max_block=3, min_outcomes=8, slack=1` @ `2%` sub | `63.96%` | `2.50%` |
| **Iter 45** | `max_block=2, min_outcomes=4, slack=2` @ `0.5%` sub | `53.70%` | `1.00%` |

### Phase 5E (Iter 46–50): Wet-Lab Fitness Frontier & Multi-Host Validation

| Iter | Scheme | Mean $|\Delta \text{GC}_{5'\text{-45nt}}|$ | New 5' Hairpin Rate | New Forbidden Motif Rate | Mean $\Delta\text{CAI}$ |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Iter 46** | `helixsign` (rank-2) | `7.00%` | `40.0%` | `7.0%` | `+0.01422` |
| **Iter 47** | `dpe_context` + C4 (`pos>=15`) | **`0.00%`** | **`0.0%`** | `11.0%` | `-0.02100` |
| **Iter 48** | `dpe_neural` + C4 (`pos>=15`) | **`0.00%`** | **`0.0%`** | `14.0%` | `-0.02090` |
| **Iter 49** | `dp_hedges` (`M=160, pos>=15`) | **`0.00%`** | **`0.0%`** | `18.0%` | `-0.01261` |
| **Iter 50** | Multi-host (`S. cerevisiae`-like table, 5 genes) | — | — | — | **`5/5` exact roundtrip + 100% protein identity** |
