# Research experiments — model weights, mesh and DNA

**Status: none of these has been run.** No artifact exists for any of them, and
no number from them appears anywhere in the product.

These five experiments were drafted on 2026-12-18 and lived only in a chat
transcript until this file. They are written down here so they are not lost,
not because they produced anything.

## Why they are not on /research

`/research` is a record of what was *measured*. `frontend/lib/researchJourney.ts`
opens with "Every number here is copied from a committed artifact under
`ml/artifacts/`", and phase 03 of that page exists specifically to document a
94.1% headline that was withdrawn once it turned out the decoder had been handed
the reference sequence. Putting unrun experiments on that page would undo the one
thing it is there to demonstrate.

**The rule: an experiment reaches /research when it has a committed artifact
under `ml/artifacts/`, and not before.** Its RESULTS.md is not enough; the page
cites artifacts, not prose.

Note also that phases 00-07 of `/research` are the DNA codon track. R3 and parts
of R4 and R5 belong to the model-weights and mesh track, which is a different
scheme with different failure modes. Those would be a second journey, not a
phase 08 of the first.

## Which one to run first

**R5.** It is the only one that can invalidate a claim the product already makes:
that the watermark is undetectable without the key. If a classifier with no key
access scores an AUC meaningfully above 0.5, the stealth wording has to change
before anything goes out. A bad result there is worth more than a good result
anywhere else in this list.

## Overlap with the build queue

P21 in `.claude/agy-queue.md` adds `ml/fingerprint/sweep_capacity.py`, which
sweeps sparse k and repetition against distortion and robustness. That sweep
covers part of R3's hardening idea (ii) and feeds R4's model-weights row. Run
P21 first and reuse its table rather than measuring the same thing twice.

## Current state assumed by these prompts

R3 reads `ml/fingerprint/`, which exists on `feat/mesh-model-provenance`. That
branch is not merged to `main`, so R3 must merge it locally first, as its prompt
says. The mesh and model code has moved since these were drafted: the TS and
Python embedders now share a margin tolerance (`MODEL_MARGIN_TOL` /
`MARGIN_TOL`), and both embedders report phases through an `onPhase` callback.
Re-read the code before trusting any baseline figure quoted below.

---

The prompts below are reproduced as drafted, unedited.

### R1 — Learned carrier selection (DNA core)

```
Project: D:\coding_files\HelixSign. Branch: exp/r1-learned-carriers (create from main, never commit to main, never push, never touch .claude/). Python in ml/, numpy + stdlib only unless ml/requirements.txt already has more. No AI attribution in commits.

RESEARCH QUESTION: our codon carrier selection (backend/src/core, see mapCarrierOffsets / CarrierLayout) is keyed-random. Does choosing carriers by a learned mutation-risk score beat random selection on payload survival, at equal capacity?

Do this: 1) read backend/src/core and ml/ to find how carriers are chosen and how mutations are simulated today, and write down the exact current baseline numbers (bit error rate vs mutation rate) by running the existing benchmark. 2) Build ml/experiments/r1_carriers/: a per-codon risk score from features that do not need the secret key (GC content in a window, codon usage frequency for the organism, position in the gene, synonymous-codon redundancy, local repeat/homopolymer structure). Fit a simple logistic regression on simulated mutations (and real variation data if any exists in test_sequences or ml/data — check first, say so if not). 3) Compare three selection policies at identical payload size and identical keys: random (baseline), lowest-risk-first, and risk-weighted-keyed (still key-dependent so an attacker cannot predict carriers — this constraint matters, keep it). 4) Sweep mutation rate 0.1%–5%, 20 seeds each, report mean BER, verification success rate, and a 95% confidence interval. 5) Also report the SECURITY cost: how much more predictable are the carriers under each policy (entropy of the selection distribution given the features but not the key).
Write ml/experiments/r1_carriers/RESULTS.md with a table, the baseline numbers, and an honest verdict including "no improvement" if that is what you find. Commit.
End with one line per file changed, nothing else.
```

### R2 — Soft-decision decoding

```
Project: D:\coding_files\HelixSign. Branch: exp/r2-soft-decoding (create from main, never commit to main, never push, never touch .claude/). No AI attribution in commits.

RESEARCH QUESTION: our decoder makes hard bit decisions before error correction. Soft-decision decoding usually buys 1–2 dB. How much does it buy us, in survivable mutation rate?

Do this: 1) find the current decode path (backend/src/core, embedCodeword / ECC) and record the exact baseline: max mutation rate at which verification still succeeds 95% of the time, over 200 seeds. 2) Implement in ml/experiments/r2_soft/ a soft decoder: per-carrier log-likelihood ratios from the codon substitution model (transitions vs transversions have different rates — use real rates, cite the source in a comment), then combine redundant carriers by summed LLR instead of majority vote, and feed soft values to the ECC (if the current ECC is Reed-Solomon, implement erasure-aware decoding using LLR magnitude to mark the least reliable symbols as erasures — Reed-Solomon corrects twice as many erasures as errors, that is where the gain should come from). 3) Compare hard vs soft vs erasure-marking across mutation rate 0.1%–8%, 200 seeds, same payloads and keys. Report the shift in the 95%-success threshold and decode time cost per call.
Write ml/experiments/r2_soft/RESULTS.md with the curves as a table, the measured gain, and the runtime cost. Be honest if the gain is under 10%. Commit.
End with one line per file changed, nothing else.
```

### R3 — Model fingerprint under real fine-tuning

```
Project: D:\coding_files\HelixSign. Branch: exp/r3-finetune-survival (create from main, never commit to main, never push, never touch .claude/). Read ml/fingerprint/ first (built on branch feat/mesh-model-provenance — if it is not merged, merge that branch into yours locally, do not push). numpy + stdlib. No AI attribution in commits.

RESEARCH QUESTION: our weight fingerprint survives quantization and pruning. The real threat is fine-tuning. At what point does fine-tuning destroy it, and can we make it survive longer at the same accuracy cost?

Do this: 1) baseline: fingerprint the tiny model, then fine-tune for 10/50/100/500/2000/10000 Adam steps on (a) the same task, (b) a shifted task (different class subset or relabelled data), (c) a different learning rate 10x higher. Record bit error rate, min projection margin, verdict and model accuracy at every checkpoint, 5 seeds. Plot margin decay vs steps. 2) Then test three hardening ideas against that baseline, each at equal accuracy cost: (i) larger embedding margin m (sweep it, and show the accuracy/robustness tradeoff curve), (ii) spreading each payload bit over more weights (sparse k sweep), (iii) placing the fingerprint preferentially in weights with small gradient magnitude on the training set — the ones fine-tuning moves least (compute real gradients, do not guess which layers those are). 3) Report which hardening gives the most fine-tuning steps survived per point of accuracy lost.
Write ml/experiments/r3_finetune/RESULTS.md: baseline decay table, the three hardening curves, the winner, and the honest statement of how many steps of fine-tuning defeat us even at our best setting. Commit.
End with one line per file changed, nothing else.
```

### R4 — Capacity ceiling

```
Project: D:\coding_files\HelixSign. Branch: exp/r4-capacity (create from main, never commit to main, never push, never touch .claude/). No AI attribution in commits.

RESEARCH QUESTION: how far are we from the information-theoretic limit? If we are close, stop optimizing. If we are at 30%, there is real headroom and that is a paper claim.

Do this: 1) model the DNA carrier channel properly: a synonymous-codon substitution channel with the measured mutation rate, carrier count N, and alphabet size per carrier. Derive its Shannon capacity in bits per codon (write the derivation in the results file, with the assumptions stated). 2) Measure our actual achieved rate: payload bits successfully recovered per codon at the 95%-success mutation rate, using the current scheme. Compute the gap in percent. 3) Do the same for the image/audio/mesh channels: estimate capacity under the stated distortion budget (for mesh, QIM capacity at step delta with coordinate rounding as the noise), and compare to achieved. 4) Identify where the biggest gap is and name the one change most likely to close it, with a rough estimate of the gain.
Write ml/experiments/r4_capacity/RESULTS.md: derivations, a table of capacity vs achieved vs gap for each medium, and the ranked list of where to spend effort. No code changes to the products. Commit.
End with one line per file changed, nothing else.
```

### R5 — Attacker's view

```
Project: D:\coding_files\HelixSign. Branch: exp/r5-detectability (create from main, never commit to main, never push, never touch .claude/). numpy + stdlib. No AI attribution in commits.

RESEARCH QUESTION: we claim the watermark is undetectable without the key. Test that claim adversarially — can a classifier that has never seen the key tell stamped from unstamped?

Do this: 1) generate a dataset of 2000 stamped and 2000 unstamped samples per medium (DNA sequences, protein structures from the mesh branch, model weight files), using MANY different random keys so the classifier cannot learn one key. 2) Train attacker models with no key access: for DNA, codon usage frequency features + k-mer statistics + a chi-square test against the organism's expected codon bias; for structures, coordinate last-digit distribution, bond length distribution, displacement statistics; for weights, per-tensor histogram moments and a projection onto random directions. Logistic regression and a small MLP. 3) Report AUC for each. AUC near 0.5 means undetectable, which is what we want. 4) If any AUC is above 0.6, find the leaking statistic, say exactly what it is, and propose the fix (for example dither the quantization so the last-digit distribution matches the unstamped one). 5) Second attack: given 50 samples stamped with the SAME key, can the attacker find the carriers by looking at which positions vary least across samples? Measure carrier recovery precision.
Write ml/experiments/r5_detectability/RESULTS.md: AUC table per medium per attacker, the leaking statistics found, carrier-recovery results, and proposed fixes. A failure here is the most valuable result in the set — report it plainly. Commit.
End with one line per file changed, nothing else.
```
