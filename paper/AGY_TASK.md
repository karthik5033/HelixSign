# Task: IEEE conference paper for HelixSign (draft LaTeX + figure scripts)

You are writing a research paper about THIS repository (HelixSign). Explore the repo yourself:
- `ml/genestamp_ml/dpe.py` (read its long docstring first: Distribution-Preserving Embedder, keyed group-balanced coding, ADG-style grouping, modes global/gene/context)
- `ml/genestamp_ml/embed.py`, `ml/genestamp_ml/naive.py`, `ml/genestamp_ml/codec.py`, `ml/genestamp_ml/channel.py`, `ml/genestamp_ml/extract.py`
- `ml/training/informed_warden.py` (Kerckhoffs informed-warden steganalysis benchmark), `ml/training/evaluate.py`, `ml/training/audit_protein_invariance.py`
- `ml/genestamp_ml/detectors/` (k-mer XGBoost detector, 1-D CNN detector)
- `backend/src/core/` (HKDF key derivation, MAC, Reed-Solomon ECC sizes, carrier layout, codon embedding, alignment on verify)
- `docs/`, `README.md`, `ml/INTEGRATION_CONTRACT.md`
- Results (THE ONLY SOURCE OF NUMBERS): `ml/artifacts/informed_warden_full.json`, `ml/artifacts/eval_results.json`, `ml/artifacts/noise_benchmark.json`, `ml/artifacts/sweep_*.json`, `ml/artifacts/audit/`

## Style (copy ONLY the style of `IEEE_Conference_Template.pdf`, NOT its content — that PDF is an unrelated hand-gesture paper)
IEEEtran conference class: `\documentclass[conference]{IEEEtran}`, US letter, two columns, Times. Title, author blocks with `\IEEEauthorblockN` / `\IEEEauthorblockA` (use placeholders: "Author One", "Dept. of Information Science and Engineering", "RV College of Engineering", "Bengaluru, India", "email@rvce.edu.in"; two authors). Abstract, `\begin{IEEEkeywords}` Index Terms, numbered sections I. INTRODUCTION with lettered subsections (A. Background and Context, B. Problem Statement, C. Contributions, D. Paper Organization), II. RELATED WORK, III. PROPOSED METHOD, IV. EXPERIMENTAL SETUP, V. RESULTS AND DISCUSSION, VI. LIMITATIONS, VII. CONCLUSION AND FUTURE WORK, REFERENCES. Target 6 pages.

## Content focus: RESEARCH, not the web app. Highlight the novelty:
1. The informed-warden finding: frequency-ranked synonymous substitution (`helixsign` scheme in the JSON = bit0 -> most frequent codon, bit1 -> second) LOOKS stealthy to detectors trained on naive watermarks (AUC ~0.48) but an informed warden (Kerckhoffs: knows the algorithm, not the key) detects it at k-mer AUC ~0.91 / CNN ~0.74. Evaluation methodology matters; uninformed evaluation overstates stealth.
2. Distribution-Preserving Embedding (DPE): keyed group-balanced block coding over synonymous codon combinations; exact decoding per block; key selects outcome within group; security bounded by measured group imbalance; block independence limits mutation blast radius; payload-level Reed-Solomon. Modes global / gene / context (dicodon). Report its informed-warden AUCs from the JSON (mean ± std over 3 seeds).
3. A NEW fourth mode is being trained tonight: **NMC-DPE (neural masked-codon host model)** — a small Transformer over codons that predicts each carrier's synonymous codon from the protein and all NON-carrier codons (which embedding never changes, so encoder and decoder compute identical distributions). Write its method subsection fully (architecture: codon+amino-acid embeddings, Transformer encoder, output restricted to the synonymous family of the site's amino acid; training with random masking of ~20% of positions on train-split genes; cross-entropy in bits/site relates to Cachin's KL epsilon-security). For ALL its numbers write the literal macro `\TODO{...}` (define `\newcommand{\TODO}[1]{\textbf{[TODO: #1]}}`) — I will fill them. Do NOT invent any number anywhere.
4. Protein invariance (synonymous only), noise robustness (from noise_benchmark.json, be honest about indel limitations), capacity/stealth sweep (sweep_*.json).
5. One short paragraph on the full system (crypto chain: HKDF, MAC, RS; registry; cross-media image watermark with crop-resilient tiling) — keep brief.

## Rules
- Every number must come from the JSON artifacts. If you can't find one, use `\TODO{}`.
- References: use `\begin{thebibliography}` with `\bibitem` (IEEE numeric style), ~15-20 entries, ONLY works you are certain exist (e.g. Church 2012 Science; Goldman 2013 Nature; Erlich & Zielinski 2017 Science; Gibson 2010 Science; Heider & Barnekow 2007 BMC Bioinformatics; Liss et al. 2012 PLoS ONE; Haughton & Balado 2013 BMC Bioinformatics; Cachin 1998 Information Hiding workshop; Filler, Judas & Fridrich 2011 IEEE TIFS syndrome-trellis codes; Reed & Solomon 1960; Chen & Guestrin 2016 KDD XGBoost; Sharp & Li 1987 Nucleic Acids Research CAI; Vaswani et al. 2017 NeurIPS; Kerckhoffs 1883). Add `% VERIFY` after any entry you are not 100% sure about.
- Keep LaTeX simple and pandoc-friendly: standard figure/table/tabular/equation/itemize; packages limited to amsmath, amssymb, graphicx, booktabs, cite, url, xcolor. No TikZ.
- Figures: write `paper/figures/make_figures.py` (matplotlib only, reads the JSON artifacts via paths relative to repo root, saves 300-dpi PNG + PDF into `paper/figures/`, IEEE-friendly: serif font, 3.5in single-column or 7.16in double-column width, colorblind-safe palette, no titles inside plots — captions go in LaTeX). Make at least:
  (a) `fig_pipeline` — a clean schematic of the embedding pipeline drawn with matplotlib patches/arrows (payload -> HMAC/HKDF -> RS ECC -> bits -> keyed carrier selection -> DPE block coding -> synonymous codon substitution -> stamped gene; verify path back);
  (b) `fig_warden_heatmap` — train-scheme x test-scheme mean AUC heatmaps, two panels (k-mer, CNN), from informed_warden_full.json, annotated values;
  (c) `fig_informed_vs_uninformed` — grouped bars: for each scheme, AUC of detector trained on naive vs informed detector, with std error bars;
  (d) `fig_noise` — recovery/BER vs noise rate from noise_benchmark.json;
  (e) `fig_sweep` — whatever stealth/capacity tradeoff sweep_*.json supports;
  (f) `fig_dpe_grouping` — illustrative diagram of group-balanced coding for one block (outcomes partitioned into 2^t groups by probability mass, key picks within group).
  Inspect the JSON structure yourself before writing the plotting code. I will run the script.
- Also write `paper/preview.css`: CSS that makes pandoc's HTML output look like an IEEEtran conference page (US letter @page, 0.75in margins, two columns with 0.25in gap, Times New Roman 10pt, centered title 24pt, small-caps section headings with roman numerals, figure captions 8pt).

Outputs: `paper/main.tex`, `paper/figures/make_figures.py`, `paper/preview.css`. Do not modify anything outside `paper/`.
Reply with one line per file changed, nothing else.
