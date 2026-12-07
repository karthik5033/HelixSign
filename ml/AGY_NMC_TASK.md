# Task: add a neural host model (NMC) as a fourth DPE mode

Read `ml/genestamp_ml/dpe.py` fully first (its docstring explains the design), plus
`ml/genestamp_ml/bio.py`, `ml/training/train_detector.py` (for `load_split_sequences`)
and `ml/training/informed_warden.py`. Do not change existing behaviour of any current mode.

## Background
DPE picks carrier codons so their distribution matches the host's. Its stealth is limited by how
good that host model is. Current modes are count tables: `global`, `gene`, `context` (dicodon).
Add `neural`: a small Transformer that predicts the codon at a carrier site from the protein
sequence and all NON-carrier codons. Embedding only rewrites carrier sites, so if every carrier
site is masked in the model input, encoder and decoder see identical input and compute identical
distributions. That is what makes it decodable.

## Files to create

### 1. `ml/genestamp_ml/nmc.py`
- Depends only on `torch`, `json`, `pathlib`, `hashlib` (NOT Biopython).
- Codon vocabulary: all 64 codons in a fixed order, plus a MASK token (id 64) and a PAD token (id 65).
- `MaskedCodonModel(nn.Module)`: embeddings for codon token + amino acid + position (learned,
  max_len 1024); `nn.TransformerEncoder` with `batch_first=True`, `norm_first=True`, d_model 192,
  4 layers, 6 heads, dropout 0.1; LayerNorm; linear head to 64 logits. Add a registered
  `[n_aa+1, 64]` additive buffer that is 0 for codons of the site's amino acid and `-inf`
  otherwise, so output is always restricted to the synonymous family. `forward(codons, aas, pad)`
  takes `src_key_padding_mask=pad`.
- Amino acids come from `data/codon_usage_ecoli.json` -> `codon_table[codon]["amino_acid"]`.
- Determinism, important: quantise each predicted family distribution to integer counts out of
  4096 and renormalise, so float differences between machines/devices cannot change a block's
  grouping. Encoder and decoder must get bit-identical probabilities.
- Inference helper `NeuralFamilyModel` with the same interface `dpe.CodonModel` exposes
  (`families()`, `size(aa)`, `family(aa, prev)`), so `dpe.py` can use it unchanged. Since the
  neural distribution is per-POSITION, not per-(aa, prev), make it work like this: a
  `predict_gene(codons, carrier_positions)` method runs the model ONCE with all carrier positions
  masked and caches `position -> [(codon, prob), ...]`; then `dpe.py` asks for a site's family by
  position. To avoid changing the block-table code's signature, pass the position through the
  existing `prev` slot: see how `_prev_sources` and `build_block_table` use `prev`, and add a
  minimal, clearly-commented branch in `dpe.py` that, when the model is a `NeuralFamilyModel`,
  keys on position instead of previous codon. Keep that change as small as you can.
- Model checkpoints live in `ml/artifacts/nmc/`.
- Add a `_self_test()` run by `python -m genestamp_ml.nmc` that builds a random-weight model and
  checks encoder/decoder agreement on quantised distributions.

### 2. `ml/training/train_nmc.py`
- argparse: `--epochs` (default 12), `--batch-size` (16), `--lr` (3e-4), `--mask-rate` (0.2),
  `--max-len` (1024), `--device` (default cuda if available), `--out` (artifacts/nmc/nmc.pt),
  `--seed` (42), `--amp` flag (default on; RTX 4060, 8 GB, use bf16/fp16 autocast and keep batches
  small enough to fit).
- Data: `load_split_sequences("train")` / `("validation")` from `training/train_detector.py`.
  Genes longer than `--max-len` codons: take a random window during training, truncate for eval.
- Training: each step, mask a random `--mask-rate` fraction of positions, cross-entropy on masked
  positions only. Log train loss and validation loss in **bits per masked site** each epoch, and
  also the bits/site of the `global` and `context` count-table models on the same validation
  positions, as the baseline to beat (this is the headline number: lower = better host model =
  stealthier). Save the best checkpoint by validation bits/site, together with the config and the
  per-epoch history, and write a JSON summary to `artifacts/nmc_training.json`.
- Print progress every N steps with elapsed time and an epoch ETA.

### 3. `ml/tests/test_nmc.py`
pytest: round-trip `embed_dpe` / `extract_dpe` with `mode="neural"` on a few genes from
`data/test_genes.fasta` recovers the bits exactly and leaves the protein unchanged
(`assert_protein_identity`); a randomly-initialised small model is fine for the test.

## Rules
- You CANNOT run terminal commands in this mode (they are auto-denied and abort the run). Use only
  file read/search/write tools. I will run the training and the tests.
- Keep the existing modes working: `mode="context"` and friends must behave exactly as now.
- Match the style of the existing code: typed signatures, docstrings that explain *why*, no new
  dependencies beyond torch/numpy which are already used.

Reply with one line per file changed, nothing else.
