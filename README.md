<div align="center">

# 🧬 HelixSign
### Synonymous Codon Watermarking & Provenance Verification for Synthetic Biology

**A damage-resistant ownership watermark engineered into the synonymous codon choices of synthetic genes—combining keyed HKDF carrier selection, Reed-Solomon error correction over GF(256), 100% protein identity preservation, a distribution-preserving embedder (DPE), and informed-warden steganalysis benchmarks.**

[![Next.js 15](https://img.shields.io/badge/Frontend-Next.js%2015%20%7C%20React%2019-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![FastAPI](https://img.shields.io/badge/Inference_API-FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![PyTorch](https://img.shields.io/badge/Deep_Learning-PyTorch%202.2-EE4C2C?style=for-the-badge&logo=pytorch&logoColor=white)](https://pytorch.org/)
[![SQLite](https://img.shields.io/badge/Database-SQLite%20(node%3Asqlite)-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://nodejs.org/api/sqlite.html)
[![License](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)](LICENSE)

</div>

---

## 🔬 Executive Summary

Biotechnology enterprises, academic institutions, and synthetic biology developers invest heavily in engineering genetic constructs, metabolic pathways, and microbial strains. Once physical samples or *in-silico* sequences are distributed, **proving intellectual property ownership and tracing misappropriated constructs is difficult**.

Traditional biological watermarking methods insert foreign non-coding barcodes or naive synonymous substitutions that create obvious statistical anomalies.

**HelixSign** embeds cryptographically signed, error-corrected ownership payloads into the **synonymous codon choices** of protein-coding sequences (CDS). Because codon substitutions are strictly synonymous, the expressed amino acid sequence remains **100% identical**. Carrier positions are chosen via **keyed HKDF permutation**, payloads are protected with **Reed-Solomon error correction over $\text{GF}(256)$**, and a **distribution-preserving embedder (DPE)** samples carrier codons to match native host codon statistics (*Escherichia coli* K-12). Rather than claiming universal undetectability, HelixSign publishes its measured detectability and capacity-versus-stealth trade-offs under an **informed-warden** threat model in [`frontend/public/benchmark.json`](frontend/public/benchmark.json).

---

## 📊 The Research Gap & State of the Art

Prior literature has proposed watermarking plasmids or synthetic genes, with differing trade-offs in protein preservation, statistical detectability, and tooling:

| System / Prior Art | Year / Venue | Primary Mechanism | Protein Identity | Informed-Warden Detectability | Interactive Red-Team Suite | Deployable Product Layer |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| **Heider & Barnekow** | *BMC Bioinformatics (2007)* | Non-coding DNA barcode | ❌ Disrupted | ❌ Rule-based | ❌ None | ❌ Script only |
| **Liss et al.** | *PLOS ONE (2012)* | Basic synonymous steganography | ✅ 100% | ❌ Heuristic | ❌ None | ❌ Research paper |
| **Gallegos et al. (Peccoud Lab)** | *ACS Synth. Biol. (2020)* | Plasmid digital signature | ❌ Extra bases | ❌ High visibility | ❌ None | ⚠️ Pilot CLI |
| **SynthID-Bio (DeepMind)** | *Google DeepMind (2026)* | ProteinMPNN amino acid nudging | ❌ Alters Protein | ⚠️ Sequence level | ❌ None | ⚠️ Internal tool |
| **🧬 HelixSign (Ours)** | **2026** | **Keyed HKDF + RS(16,8) over GF(256) + Codon DPE** | **✅ 100% Invariant** | **Rank-2 RSCU: k-mer AUC $0.9132 \pm 0.0051$, CNN AUC $0.7369 \pm 0.0291$; DPE (8–128 sites): k-mer AUC $0.5204$–$0.8501$** | **✅ Attacker Arena (5 vectors)** | **✅ Full Web Platform & API** |

### Critical Failure Modes in Existing Solutions:
1. **Exogenous Sequence Vulnerability:** Non-coding barcode inserts introduce distinct sequence signatures easily identified by sequence alignment (BLAST) and excised via CRISPR-Cas or restriction digestion without impacting host cell viability.
2. **Translational Perturbation:** Approaches that modify amino acid sequences risk altering enzyme folding kinetics, binding affinity, or catalytic efficiency.
3. **Statistical Detectability:** Naive synonymous replacement (e.g., always choosing the rarest synonymous codon) creates strong codon bias shifts detected at $0.9996 \pm 0.0000$ k-mer AUC and $0.9736 \pm 0.0316$ 1D-CNN AUC.
4. **Evolutionary Degradation:** Replication drift (substitutions, insertions, deletions) and targeted synonymous re-encoding attacks degrade uncoded watermarks.

---

## 💡 Core Mechanisms

### 1. Zero-Perturbation Functional Invariant ($\mathcal{P}(s') \equiv \mathcal{P}(s)$)
By restricting the watermarking action space strictly to the synonymous codon manifold of degenerate amino acids, HelixSign guarantees that the translated protein sequence $\mathcal{P}(s')$ of the watermarked construct is **100% identical** to the un-watermarked wildtype $\mathcal{P}(s)$.

### 2. Distribution-Preserving Embedder (DPE)
To reduce statistical bias relative to naive or deterministic rank-2 codon mapping, the DPE samples synonymous codons at carrier positions to match native host codon usage statistics (*Escherichia coli* K-12). It does **not** enforce homopolymer or GC constraints: those are only measured and reported after stamping, never used to constrain the choice. As shown in the capacity/stealth frontier below, statistical detectability depends directly on how many carrier sites are embedded per gene.

### 3. Keyed Cryptographic Carrier Permutation
To prevent unauthorized extraction or localized tampering, carrier codon positions are selected via an **HKDF (HMAC-based Extract-and-Expand Key Derivation Function)** initialized with a master secret and construct metadata. Without the private key, an adversary cannot determine which codons carry payload bits versus background host adaptation.

### 4. Burst-Resistant Reed-Solomon Error Correction Code (ECC)
Payloads are mapped into Galois Field $\text{GF}(256)$ codewords with configurable parity (e.g., 8 payload bytes + 8 parity bytes = 16-byte block). Codewords are pseudo-randomly interleaved and tiled across the coding sequence, enabling payload recovery after point mutations or indel noise.

### 5. Empirical Steganalysis & Interactive Red-Team Arena
HelixSign evaluates watermarked sequences using two detector architectures ($k$-mer XGBoost and a 1D Convolutional Neural Network) and publishes frozen corpus-level benchmarks under an informed-warden threat model alongside an interactive **Attacker Arena** covering 5 sequence-level attack vectors.

---

## 🛡️ Threat Model

HelixSign is evaluated under an **informed-warden** threat model (recorded in [`frontend/public/benchmark.json`](frontend/public/benchmark.json)):

> Adversary knows the embedding algorithm and holds stamped samples; only the key (carrier positions + payload bits) is secret. Detectors are trained on the same scheme they are evaluated on, with a different watermark key and disjoint genes.

- **Evaluation corpus:** *Escherichia coli* K-12, partitioned at the gene level into `2,655` train / `548` validation / `568` test genes (test genes never seen in training). The k-mer and CNN detectors are trained on a random cap of `2,400` of the training genes; the NMC host model is trained on all `2,655`. Evaluated across seeds `42`, `100`, and `2026`. Source of record: `ml/artifacts/informed_warden_full.json`.
- **Why earlier near-chance (`0.50`) claims were wrong:** Earlier evaluations scored detectors trained on a *different* watermark scheme than the one under test (a **mis-specified** warden). When trained on the wrong scheme, detectors collapse to roughly coin-flip accuracy (`0.4806` k-mer and `0.4824` CNN on Rank-2 RSCU; `0.4701` k-mer and `0.5153` CNN on Naive). Under the proper informed-warden model, detectors are far stronger:

| Scheme | Description | Informed k-mer AUC | Informed 1D-CNN AUC | Mis-specified k-mer AUC | Mis-specified 1D-CNN AUC |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Naive (least-frequent codon)** | Deliberately detectable control: always picks the rarest synonymous codon. | `0.9996 ± 0.0000` | `0.9736 ± 0.0316` | `0.4701` | `0.5153` |
| **Rank-2 RSCU (original HelixSign)** | Bit 0 to the most frequent synonymous codon, bit 1 to the second most frequent. | `0.9132 ± 0.0051` | `0.7369 ± 0.0291` | `0.4806` | `0.4824` |

### Caveats
- AUC is a property of a corpus, not of a single sequence; there is no per-request stealth AUC.
- Each detector is trained on the same scheme it is scored against, with a different watermark key and disjoint genes (informed-warden model).
- **Carrier-count mismatch (`M=64` vs. live full-gene tiling):** The corpus AUCs above (`0.9132` k-mer / `0.7369` CNN) are measured at `M = 64` carrier sites per gene (`ml/artifacts/informed_warden_full.json`), whereas the live `stampService` (`buildCarrierLayout`) tiles the 128-bit codeword across **all eligible codons** (e.g. `209` sites on `sfGFP`). Because detectability rises with carrier count (`0.5204` at `M=8` $\to$ `0.8501` at `M=128` for `dpe_context`), the shipped full-gene configuration is more detectable than the `M=64` benchmark figure.
- Stealth here means statistical indistinguishability only. The biological cost of the substitutions (mRNA folding, tRNA adaptation, expression) is not measured yet.

---

## 📈 Capacity vs. Stealth

Informed $k$-mer warden against the codon-context DPE (~`0.46` bits/site approx), varying how many carrier sites a gene uses. Detectability rises with payload size:

| Carrier Sites | Informed k-mer AUC | Slack Bits |
| :---: | :---: | :---: |
| `8` | `0.5204` | `6` |
| `16` | `0.5422` | `6` |
| `32` | `0.6117` | `6` |
| `64` | `0.7316` | `6` |
| `128` | `0.8501` | `6` |

---

## 🏛️ End-to-End System Architecture

```mermaid
flowchart TD
    classDef inputStyle fill:#1e1e24,stroke:#4a5568,stroke-width:2px,color:#fff;
    classDef cryptoStyle fill:#1a365d,stroke:#2b6cb0,stroke-width:2px,color:#fff;
    classDef mlStyle fill:#2d3748,stroke:#805ad5,stroke-width:2px,color:#fff;
    classDef storageStyle fill:#1c4532,stroke:#38a169,stroke-width:2px,color:#fff;
    classDef resultStyle fill:#742a2a,stroke:#e53e3e,stroke-width:2px,color:#fff;

    subgraph InputStage ["1. Provenance Ingestion"]
        CDS["Wildtype Coding Sequence (CDS)<br/>[E. coli K-12 Host]"]:::inputStyle
        Meta["Ownership Metadata<br/>[Owner, Project, Batch]"]:::inputStyle
    end

    subgraph CryptoECC ["2. Cryptographic Framing & Coding"]
        HKDF["HKDF Key Derivation<br/>K = HKDF(MasterSecret, OwnerCode)"]:::cryptoStyle
        MAC["16-bit Keyed Truncated HMAC"]:::cryptoStyle
        ECC["Reed-Solomon Encoder<br/>GF(256) [8 Data + 8 Parity]"]:::cryptoStyle
        Permute["Carrier Codon Permutation<br/>Pseudorandom Indices (PRNG_K)"]:::cryptoStyle
    end

    subgraph EmbeddingEngine ["3. Synonymous Codon Embedding"]
        SynFilter["Synonymous Degeneracy Filter<br/>Exclude Met(ATG) & Trp(TGG)"]:::mlStyle
        Embed["Bit-to-Codon Carrier Mapper"]:::mlStyle
        DPE["Distribution-Preserving Embedder (DPE)<br/>Host Codon Frequency Sampling"]:::mlStyle
        ProofCheck{"Protein Invariant Check<br/>P(s') == P(s) ?"}:::mlStyle
    end

    subgraph Distribution ["4. Artifact Generation & Storage"]
        FASTA["Stamped FASTA Sequence"]:::storageStyle
        Registry[("Provenance Registry<br/>SHA-256 Sequence Ledger")]:::storageStyle
    end

    subgraph VerificationPath ["5. Verification & Red-Teaming Suite"]
        Suspect["Suspect / Mutated Construct"]:::resultStyle
        AlignExtract["Carrier Extraction & Alignment"]:::resultStyle
        RSDecode["Reed-Solomon Decoder<br/>Error & Erasure Correction"]:::resultStyle
        Detectors["Detector Evaluation<br/>XGBoost & 1D CNN Probabilities"]:::resultStyle
        Arena["Attacker Arena<br/>Mutation, Trimming, Shuffling"]:::resultStyle
    end

    %% Pipeline Connections
    Meta --> HKDF
    Meta --> MAC
    MAC --> ECC
    CDS --> Permute
    HKDF --> Permute
    ECC --> Embed
    CDS --> SynFilter
    SynFilter --> Embed
    Permute --> Embed
    Embed --> DPE
    DPE --> ProofCheck
    ProofCheck -- "Verified (100% Identity)" --> FASTA
    ProofCheck -- "Verified" --> Registry

    Suspect --> AlignExtract
    HKDF -.-> AlignExtract
    AlignExtract --> RSDecode
    RSDecode --> Registry
    Suspect --> Detectors
    Suspect --> Arena
```

---

## 🔄 Cryptographic & Biological Data Flow

The following sequence diagram details the interaction between client requests, cryptographic framing, synonymous codon embedding, and database persistence:

```mermaid
sequenceDiagram
    autonumber
    actor User as Biotech Researcher
    participant UI as HelixSign Web App (Next.js)
    participant API as Backend Orchestrator (Node/TS)
    participant ML as ML Inference Engine (FastAPI)
    participant DB as Provenance Ledger (DB)

    User->>UI: Submit CDS + [Owner, Project, Batch]
    UI->>API: POST /api/stamp { sequence, owner, project, batch }
    
    rect rgb(26, 32, 44)
        Note over API: Cryptographic & Coding Stage
        API->>API: Pack 64-bit Payload [Owner(16) | Project(16) | Batch(16) | MAC(16)]
        API->>API: Encode RS(16, 8) in GF(256) -> 128-bit Codeword
        API->>API: Derive Carrier Permutation via HKDF(MasterKey, OwnerCode)
    end

    API->>ML: POST /ml/embed { sequence, codewordBits, carrierPositions }
    
    rect rgb(45, 55, 72)
        Note over ML: Biological Invariant & DPE Sampling
        ML->>ML: Filter degenerate synonymous codon loci
        ML->>ML: Sample carrier codons via Distribution-Preserving Embedder (DPE)
        ML->>ML: Assert Biopython: translate(s') == translate(s)
        ML->>ML: Compute CAI similarity, GC delta, homopolymer stats
    end
    
    ML-->>API: Return { stampedSequence, proteinMatch: 100%, mutations, stats }
    
    rect rgb(28, 69, 50)
        Note over API,DB: Provenance Ledger Persistence
        API->>DB: INSERT into stamps (hash(s'), owner, project, batch, metadata)
        DB-->>API: Confirmation (UUID)
    end

    API-->>UI: 200 OK: Stamped FASTA, Codon Diff Map, Proof Metrics
    UI->>User: Display 100% Protein Identity Proof, Codon Highlighter, & Download Button
```

---

## 🥊 Robustness & Red-Teaming Arena

HelixSign tests watermark survivability against sequence-level channel noise and tampering:

```mermaid
graph LR
    subgraph AdversaryCapabilities ["Adversary Capabilities"]
        A1["Point Mutation Drift (0.1% - 5.0%)"]
        A2["Terminal Sequence Trimming (5' & 3')"]
        A3["Contiguous Block Deletion"]
        A4["Synonymous Codon Shuffling"]
        A5["Global Synonymous Re-encoding"]
    end

    subgraph DefenseMechanism ["HelixSign Defense Architecture"]
        D1["Reed-Solomon ECC Parity (GF(256))"]
        D2["Interleaved Multi-Tile Redundancy"]
        D3["HKDF Keyed Carrier Concealment"]
        D4["Distribution-Preserving Host Sampling"]
        D5["Registry-Assisted Genomic Alignment"]
    end

    A1 --> D1
    A2 --> D2
    A3 --> D5
    A4 --> D1
    A5 --> D3
```

---

## 💻 The Platform Application Suite

HelixSign is exposed through a Next.js web workspace and REST API:

### 1. 🧬 Stamp Studio (`/stamp`)
- **Input:** Wildtype CDS (FASTA/raw text) and ownership credentials.
- **Proof Panel:** Side-by-side amino acid sequence verification proving **100.0% protein preservation**.
- **Mutation Track:** Dynamic sequence visualizer highlighting which synonymous codons were modified.
- **Biophysical Validation:** Delta GC% analysis, host Codon Adaptation Index (CAI) score, and homopolymer safety guards.

### 2. 🔍 Authenticator & Verification (`/verify`)
- **Input:** Suspect, contaminated, or recovered sequence.
- **Output:** Decoded provenance credentials (Owner, Project, Batch ID), Reed-Solomon symbol error correction metrics, and confidence score.

### 3. 🛡️ Stealth Check (`/stealth`) & Steganalysis Benchmark (`/benchmark`)
- **Per-sequence detector probabilities (`/stealth`):** Queries the $k$-mer XGBoost and 1D-CNN detectors on the active construct (probabilities only; displays an explicit warning banner when `scoreSource === 'synthetic-stub'` indicates no ML service is attached).
- **Corpus benchmark (`/benchmark`):** Loads [`frontend/public/benchmark.json`](frontend/public/benchmark.json) to display the informed-warden scheme AUCs, mis-specified detector baseline, capacity-versus-stealth frontier chart, and caveats.

### 4. ⚡ Stress & Attacks (`/stress`)
- Interactive sliders for channel simulation (Substitution Rate: $0.1\% - 5.0\%$, Indel Rate: $0.0\% - 2.0\%$) and 5 attack vectors (point mutation, synonymous recoding, synonymous shuffling, end trimming, block deletion).

### 5. 📜 Provenance Registry Ledger (`/registry`)
- Persistent ledger recording SHA-256 sequence integrity hashes, timestamps, ownership metadata, and capacity utilization, plus reference *E. coli* and reporter gene presets.

---

## 📁 Repository Layout & Monorepo Isolation

HelixSign is organized across three isolated domains:

```
HelixSign/
├── frontend/                       # Next.js 15, React 19, Tailwind, Recharts
│   ├── app/                        # App Router routes (/stamp, /verify, /stealth, /benchmark, /stress, /registry)
│   ├── components/                 # Sequence viewers, codon diff visualizer, command palette
│   ├── public/benchmark.json       # Frozen informed-warden steganalysis benchmark data
│   └── lib/                        # Client state & API client
│
├── backend/                        # Next.js TypeScript API & Orchestration
│   ├── src/app/api/                # REST endpoints (/stamp, /verify, /stealth, etc.)
│   ├── src/core/                   # HKDF crypto, 64-bit payload packaging, RS(16,8) ECC
│   ├── src/attacks/                # Attack Arena mutation and shuffling engine
│   └── src/services/               # Database client, benchmark loader & ML service proxy
│
├── ml/                             # Python Deep Learning & Evaluation Engine
│   ├── data/                       # E. coli K-12 reference genome & codon usage tables
│   ├── genestamp_ml/               # Biopython translation, DPE embedder, extractors
│   │   └── detectors/              # k-mer XGBoost and 1D CNN detectors
│   ├── training/                   # Detector training & informed-warden benchmark scripts
│   └── api/                        # FastAPI inference microservice (:8000)
│
├── contracts/                      # Frozen API Specifications
│   ├── api-spec.json               # OpenAPI 3.1.0 Contract
│   └── fixtures/                   # Deterministic JSON mock responses
│
├── docs/                           # Documentation & Reference Papers
├── HOW_TO_RUN.md                   # Terminal commands to run everything
└── README.md                       # Architecture & Empirical Overview
```

---

## 🚀 Quickstart & Local Setup

### Prerequisites
- Node.js $\ge 20.0$
- Python $\ge 3.10$
- Git

### 1. ML Microservice Setup (Port 8000)
```bash
cd ml
python -m venv .venv
source .venv/bin/activate    # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn api.serve:app --host 127.0.0.1 --port 8000 --reload
```
*Interactive Swagger Documentation:* `http://127.0.0.1:8000/docs`

### 2. Backend Orchestrator Setup (Port 3001)
```bash
cd backend
npm install
cp .env.example .env.local
npm run dev
```
*Health Diagnostic Probe:* `http://localhost:3001/api/health`

### 3. Frontend Application Setup (Port 3000)
```bash
cd frontend
npm install
npm run dev
```
*Application Interface:* `http://localhost:3000`

---

## 🔒 Security, Ethics & Biosecurity Dual-Use Statement

HelixSign is developed strictly for **authorized intellectual property provenance, anti-counterfeiting, and academic/commercial strain verification**.
- It is **not** designed to bypass biosecurity screening protocols or disguise restricted agents.
- Carrier locations are keyed; authorized screening providers equipped with master auditing keys can verify construct authenticity.
- For additional ethical standards and disclosure policies, refer to [SECURITY.md](file:///d:/coding_files/HelixSign/SECURITY.md).

---

## 👥 Development Team & Governance

- **Person 1 (Frontend Lead):** UI/UX Design, Interactive Sequence Diff Viewer, Benchmark & Analytics ([03-FRONTEND_GUIDE.md](docs/guides/03-FRONTEND_GUIDE.md))
- **Person 2 (Backend Lead):** HKDF Cryptography, Reed-Solomon Coding, Attack Arena Engine, Registry Persistence ([04-BACKEND_GUIDE.md](docs/guides/04-BACKEND_GUIDE.md))
- **Person 3 (ML & Data Lead):** *E. coli* Genomic Data Prep, Distribution-Preserving Embedder, XGBoost & CNN Detectors ([05-ML_DATA_GUIDE.md](docs/guides/05-ML_DATA_GUIDE.md))
- **Architecture & Rules:** [RULES_OF_ENGAGEMENT.md](docs/guides/RULES_OF_ENGAGEMENT.md) & [06-MONITORING_AND_INTEGRATION_GUIDE.md](docs/guides/06-MONITORING_AND_INTEGRATION_GUIDE.md)

---

## 📄 License

Distributed under the MIT License. See [LICENSE](file:///d:/coding_files/HelixSign/LICENSE) for more details.
