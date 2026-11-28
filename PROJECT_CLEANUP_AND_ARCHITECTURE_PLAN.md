# HelixSign (GeneStamp): Cleanup, Biological Naming & Backend-Connected Architecture Plan

> **Source of Truth:** `proto.pdf` (*GeneStamp: Stealth-Tested Ownership Tagging for Engineered DNA*) and `steganographic-dna-storage-proposal.pdf` (*Steganographic DNA Storage via Adversarial Generative Architectures*), cross-referenced against the actual implemented endpoints in `backend/src/app/api/*` and `ml/api/serve.py`.

---

## 1. What the Product Actually Is (No Sci-Fi)

HelixSign is a **DNA Ownership Watermarking & Verification Platform** for engineered coding sequences (plasmids, synthetic genes, engineered strains).

It solves four concrete biological & cryptographic problems:
1. **Watermark Embedding (Stamp):** Hide a short, error-corrected ownership ID (Organization, Project, Batch + MAC/CRC) inside **synonymous codons** of a coding sequence (CDS) using a secret key (HKDF-SHA256). The translated amino acid sequence stays **100% identical**.
2. **Watermark Recovery & Provenance (Verify & Trace):** Given a suspect or mutated DNA sequence, extract the hidden ID, repair sequencing/mutation errors with **Reed-Solomon RS(16,8)** over $\text{GF}(2^8)$, and look up the owner in the **Registry**.
3. **Statistical Stealth Testing (Stealth Check):** Prove that the watermarked DNA looks natural to biological/ML detectors (**k-mer XGBoost** and **1D-CNN**) by scoring it near chance ($\text{AUC} \approx 0.50$) compared to a naive encoding baseline ($\text{AUC} \approx 1.0$).
4. **Robustness & Attack Testing (Stress Lab & Attack Arena):** Measure watermark survival under sequencing noise (substitutions, insertions, deletions from `0.1%` to `5%`) and deliberate stripping attacks (synonymous recoding, codon shuffling, trimming).

---

## 2. Route & File Audit: Keep vs. Merge vs. Delete

Currently, `frontend/app/(auth)/` has **24 routes** — most of them leftover boilerplate from an old acoustic/TDA template (*EchoSense*) or duplicate screens.

### A. Routes to DELETE Completely (Template Leftovers / Hallucinated)
These routes have **nothing** to do with DNA watermarking in `proto.pdf` or the proposal:

| Route / File | Why Remove |
| :--- | :--- |
| `app/(auth)/topology-engine/page.tsx` | Leftover TDA ("Codon Manifold Engine" / Takens phase space / Betti curves). Not in either PDF. |
| `app/(auth)/localization/page.tsx` | Overlaps with Stamp/Verify; uses acoustic localization geometry diagrams. |
| `app/(auth)/alerts/page.tsx` | Leftover EchoSense alerts page. |
| `app/(auth)/analytics/page.tsx` | Leftover EchoSense analytics page. |
| `app/(auth)/audit/page.tsx` | Leftover template audit page (registry already tracks stamps). |
| `app/(auth)/cases/page.tsx` & `cases/[id]/page.tsx` | Leftover template case management. |
| `app/(auth)/chat/page.tsx` | Leftover template chat page. |
| `app/(auth)/data-ingestion/page.tsx` | Duplicate of `/upload` and `/input`. |
| `app/(auth)/financial/page.tsx` | Leftover EchoSense financial page. |
| `app/(auth)/network/page.tsx` | Leftover EchoSense network page. |
| `app/(auth)/profiles/page.tsx` & `profiles/[id]/page.tsx` | Leftover EchoSense profiles page. |

### B. Components & Diagrams to DELETE Completely (Hallucinated / Irrelevant)
These components were carried over from the old template and filled with fake biological labels:

| Component | Why Remove |
| :--- | :--- |
| `components/tda/TakensPhaseSpace.tsx` | Dynamical systems delay-coordinate attractor ($\tau=4, d=3$) — has zero mathematical connection to DNA watermarking. |
| `components/tda/BettiCurvesChart.tsx` | Persistent homology ($H_0/H_1$) topological data analysis — not used anywhere in the backend or ML. |
| `components/tda/PersistenceDiagram.tsx` | Birth-death topological persistence plot — pure template hallucination. |
| `components/tda/SignalWaveformPlot.tsx` | Acoustic signal waveform plot disguised with codon labels. |
| `components/architecture/TdaPipelineDiagram.tsx` | Explains the old TDA pipeline instead of Reed-Solomon + Synonymous Codon + WGAN-GP. |
| `components/architecture/LocalizationGeometryDiagram.tsx` | Acoustic sensor geometry diagram. |
| `components/architecture/DecisionEngineDiagram.tsx` | Old EchoSense decision engine diagram. |
| `components/landing/DnaHelix3DShowcase.tsx` | Heavy decorative 3D canvas animation; replace with clean sequence + protein proof view if keeping a landing page. |

### C. Consolidated Routes to KEEP (5 Core App Routes + Docs)
Merge the overlapping `/input`, `/upload`, `/analysis`, `/compare`, `/monitor`, `/dashboard`, `/datasets`, `/reports` into **one cohesive, linear 5-route console**:

| New Route | Replaces | Purpose |
| :--- | :--- | :--- |
| `/stamp` | `/input` + `/upload` + `/analysis` | **Step 1 — Stamp & Inspect:** Paste CDS or upload FASTA, enter Owner/Project/Batch ID, generate watermarked DNA, inspect 100% protein translation match, GC%, homopolymer check, and download FASTA. |
| `/verify` | `/reports` (partial) + verify panel | **Step 2 — Verify & Forensic Trace:** Paste or upload a suspect/mutated DNA sequence, decode watermark via RS(16,8), show recovered Owner/Project/Batch, errors corrected, and registry match confidence. |
| `/stealth` | `/compare` | **Step 3 — Stealth Evaluation:** Compare your stamped sequence vs. a naive encoding baseline using the trained k-mer XGBoost and 1D-CNN detectors (ROC/probability scores, target $\approx 0.50$). |
| `/stress` | `/monitor` | **Step 4 — Channel Stress & Attack Lab:** Run substitution/indel noise sweeps (`0.1%`–`5%`) and deliberate attacks (trimming, codon shuffling, synonymous recoding) to measure recovery rate and break-point. |
| `/registry` | `/dashboard` + `/datasets` + `/reports` | **Step 5 — Stamped Sequence Registry & Presets:** View all stamped constructs stored in SQLite, load reference E. coli CDS benchmarks, export JSON/FASTA provenance records. |
| `/settings` | `/settings` | Host organism codon table (`E. coli K-12 Table 11`), ECC parameters (`RS(16,8)`), and API health check. |

*(Optional: keep `/docs` and `/architecture` updated to reflect only the real pipeline.)*

---

## 3. Terminology Cleanup: Sci-Fi Names → Clear Biological & Scientific Names

| Old Sci-Fi / Hallucinated Name | New Plain Scientific / Biological Name |
| :--- | :--- |
| Construct Ingestion & Stamp Studio | **Watermark Coding Sequence (Stamp)** |
| Steganographic Pipeline Explorer | **Sequence & Translation Proof** |
| Carrier Locus Mapping | **Synonymous Codon Edits** |
| Codon Manifold & Realism Engine | *(Remove — replace with Stealth Evaluation)* |
| Channel Stress Lab & Monitor | **Sequencing Noise & Attack Testing** |
| Host CAI Concordance / Attractor | **Codon Adaptation Index (CAI)** |
| Adversarial Loss / Telemetry Inspector | **Detector Score (Natural vs. Watermarked)** |
| Forensic Trace ("Shazam for strains") | **Sequence Origin Lookup (Forensic Trace)** |
| Genomic CDS Datasets | **Reference Gene Library** |
| In-Silico Translation Invariance Proof | **Amino Acid Identity Check (100% Match)** |
| Stamped Construct Provenance Ledger | **Watermark Registry** |

---

## 4. Exact Backend & ML Math Connections (No Fake Data)

Every single UI panel, number, and chart must come directly from the existing endpoints in `backend/src/app/api/*` and `ml/api/serve.py`. Nothing should be hardcoded or simulated on the frontend.

| Frontend Screen | User Action | Backend Endpoint (`:3001`) | ML Service Endpoint (`:8000`) | Real Mathematical Computation Returned |
| :--- | :--- | :--- | :--- | :--- |
| **1. Stamp (`/stamp`)** | Paste CDS + Owner/Project/Batch + Click **Stamp Sequence** | `POST /api/stamp` | `POST /ml/embed` | 1. Encodes 64-bit ID + MAC into 128-bit **RS(16,8)** $\text{GF}(2^8)$ codeword.<br>2. Derives carrier codon indices via **HKDF-SHA256(key, gene)**.<br>3. Substitutes synonymous codons preserving amino acids.<br>4. Returns `stampedSequence`, `carrierPositions`, `mutations[]`, `proteinMatch = 100%`, `gcContent`, `caiScore`, `maxHomopolymer`. |
| **1b. Codon Usage Panel** | View host codon preferences | — | `GET /ml/codon-usage` | Returns actual codon relative adaptiveness ($w_i$) from `codon_usage_ecoli.json` for host Table 11. |
| **2. Verify & Trace (`/verify`)** | Paste suspect/mutated DNA + Click **Verify** | `POST /api/verify` | `POST /ml/extract` | 1. Reads carrier loci via keyed placement (or synchronization alignment if indels occurred).<br>2. Decodes codeword using **Reed-Solomon RS(16,8)**.<br>3. Returns `verified`, `owner`, `project`, `batch`, `errorsCorrected`, `erasures`, `proteinSimilarity`. |
| **2b. Origin Lookup (`/verify`)** | Paste unknown sequence + Click **Trace Origin** | `POST /api/trace` | `POST /ml/extract` + SQLite match | Searches registered stamped constructs in SQLite, computes sequence alignment & similarity, returns `matchedRecord`, `confidence`, and `tamperedPositions`. |
| **3. Stealth Check (`/stealth`)** | Click **Run Detector Comparison** | `POST /api/stealth` | `POST /ml/naive-encode`<br>`POST /ml/detect` | 1. Generates a naive (unconstrained) watermarked baseline via `/ml/naive-encode`.<br>2. Runs **k-mer XGBoost** (`kmer_detector.pkl`) and **1D-CNN** (`cnn_detector.pt`) on Wildtype, Stamped, and Naive sequences.<br>3. Returns exact `kmerProbability` and `cnnProbability` (target $\approx 0.50$ for Stamped vs. $\approx 1.0$ for Naive). |
| **4. Stress & Attack Lab (`/stress`)** | Adjust noise sliders (`0.1%`–`5%`) + Click **Run Noise Sweep** | `POST /api/stress` | `POST /ml/channel` + `/ml/extract` | Injects binomial/Poisson substitution and indel noise into the stamped DNA across $N$ Monte Carlo trials, runs RS(16,8) extraction on each trial, and returns `recoveryRate`, `meanErrorsCorrected`, `meanErasures`, and per-trial pass/fail results. |
| **4b. Attack Arena (`/stress`)** | Select attack (`mutation`, `trimming`, `deletion`, `synonymous_recode`) + intensity | `POST /api/attack` | `backend/src/attacks/*` + `/ml/extract` | Applies real sequence corruption (`mutation.ts`, `trimming.ts`, `deletion.ts`, `synonymous.ts`), attempts RS(16,8) recovery, and plots survival vs. attack intensity to show exact break-point. |
| **5. Registry (`/registry`)** | View saved stamps / load sample gene | `GET /api/registry` | — | Reads persisted SQLite rows (`id`, `ownerName`, `projectName`, `batchName`, `geneName`, `sequenceHash`, `stampedSequence`, `carrierPositions`, `createdAt`). |
| **System Health** | Check API + ML status | `GET /api/health` | `GET /health` | Confirms `ml_ready: true` (`kmer_detector.pkl` and `cnn_detector.pt` loaded). |

---

## 5. Diagrams & Visualizations: What Is Actually Needed

Keep **only 4 simple, scientifically meaningful visualizations** (all built with Recharts or clean HTML tables — zero custom sci-fi canvases):

1. **Sequence & Codon Diff Table** (on `/stamp`):
   - Side-by-side codon comparison showing only the modified carrier loci: `Codon # | Wildtype → Stamped | Amino Acid | Codon Weight (w_i)`.
   - Amino acid translation bar confirming `0` amino acid changes (`100% Protein Match`).
2. **Detector Probability Bar / Comparison Chart** (on `/stealth`):
   - Simple grouped bar chart from Recharts comparing `Wildtype`, `HelixSign Stamped`, and `Naive Watermark` across the **k-mer XGBoost** and **1D-CNN** detector probabilities (`0.0` to `1.0`, with a `0.50` random-chance reference line).
3. **Recovery Rate vs. Noise / Attack Intensity Curve** (on `/stress`):
   - Simple line/area chart from Recharts plotting **RS(16,8) Recovery Rate (%)** vs. **Mutation / Indel / Recoding Rate (%)** from `POST /api/stress` and `POST /api/attack`, clearly marking the error-correction threshold ($t = 4$ symbol errors per 16-symbol codeword).
4. **System Pipeline Diagram** (on `/architecture`, if kept):
   - Plain 4-box flowchart matching Page 3 of `steganographic-dna-storage-proposal.pdf`:
     `[Payload ID] → [RS(16,8) Encoder] → [Keyed Synonymous Codon Embedder] → [Watermarked DNA]`
     branching to `[Noisy Channel / Attacks → RS(16,8) Decoder]` and `[k-mer + CNN Detectors]`.

---

## 6. Unified Navigation & User Flow

Instead of 10 disconnected tabs, the sidebar should follow the exact **5-step lab workflow** from `proto.pdf`:

```text
Navigation
├── 1. Stamp Sequence       (/stamp)     ← Start here: paste CDS / FASTA, embed ID, download FASTA
├── 2. Verify & Trace       (/verify)    ← Upload suspect DNA, decode ID, check registry origin
├── 3. Stealth Check        (/stealth)   ← Score Stamped vs. Naive on k-mer & 1D-CNN detectors
├── 4. Stress & Attacks     (/stress)    ← Test survival against sequencing noise & codon attacks
├── 5. Registry             (/registry)  ← Browse all stamped constructs & reference genes
└── Settings                (/settings)  ← Host organism table & API status
```

### How the Flow Works for a User
1. User lands on **`/stamp`** (or clicks **Stamp Sequence** from the landing page).
2. They paste a coding sequence (or pick a reference gene like `lacZ`, `sfGFP`, `SpCas9`), enter `Owner / Project / Batch`, and click **Stamp Sequence**.
3. The stamped sequence is stored in active session state and saved to the SQLite **Registry** (`POST /api/stamp`).
4. Right from the result panel, inline next-step buttons guide the user forward:
   - **"Test Stealth →"** jumps to `/stealth` with the active stamped sequence pre-loaded and runs `POST /api/stealth`.
   - **"Test Noise & Attacks →"** jumps to `/stress` with the active sequence pre-loaded.
   - **"Verify / Simulate Tampering →"** jumps to `/verify` with the sequence ready to test extraction or trace.
5. Every route reads the same active construct from `ConstructContext` (or lets the user pick any saved construct from `/registry`), so the entire app feels like **one continuous workflow** rather than separate disconnected tools.
