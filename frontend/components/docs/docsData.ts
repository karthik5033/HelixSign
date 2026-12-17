export interface DocArticle {
  id: string;
  category: string;
  categoryTitle: string;
  subcategory: string;
  title: string;
  readingTime: string;
  lead: string;
  badges: string[];
  content: {
    overviewText: string;
    keyPoints?: { title: string; description: string }[];
    mathFormula?: {
      title: string;
      formula: string;
      explanation: string;
    };
    codeSnippets?: {
      python?: string;
      curl?: string;
      typescript?: string;
      cpp?: string;
    };
    schemaJson?: string;
    callout?: {
      type: "note" | "tip" | "caution";
      title: string;
      text: string;
    };
    tableData?: {
      headers: string[];
      rows: string[][];
    };
    relatedTopics?: {
      title: string;
      desc: string;
      id: string;
    }[];
  };
}

export interface NavGroup {
  name: string;
  items: {
    id: string;
    label: string;
    iconName: string;
    isExternal?: boolean;
    href?: string;
  }[];
}

export const DOCS_NAV_GROUPS: NavGroup[] = [
  {
    name: "PLATFORM",
    items: [
      { id: "overview", label: "Documentation Home", iconName: "Home" },
      { id: "quickstart", label: "Quick Start Guide", iconName: "PlayCircle" },
      { id: "architecture", label: "System Architecture", iconName: "Layers" },
      { id: "http-cli", label: "HTTP & CLI Usage", iconName: "Terminal" },
    ],
  },
  {
    name: "PIPELINE CORE",
    items: [
      { id: "codon-embedding", label: "Codon Embedding", iconName: "GitBranch" },
      { id: "keys-integrity", label: "Keys & Integrity", iconName: "ShieldCheck" },
      { id: "error-correction", label: "Error Correction", iconName: "CheckCircle2" },
      { id: "carrier-alignment", label: "Carrier Alignment", iconName: "Crosshair" },
      { id: "dpe-embedder", label: "DPE & Stealth", iconName: "Activity" },
      { id: "codon-viability", label: "Host Codon Viability", iconName: "Activity" },
      { id: "synthesis-constraints", label: "Synthesis & Motifs", iconName: "CheckCircle2" },
      { id: "model-benchmarks", label: "Steganalysis AUC", iconName: "BarChart3" },
      { id: "media-encoding", label: "File, Image & Audio", iconName: "Share2" },
      { id: "structure-provenance", label: "3D Structure", iconName: "Crosshair" },
      { id: "model-fingerprinting", label: "Model Weights", iconName: "Layers" },
      { id: "research-journey", label: "Research Journey", iconName: "BookOpen" },
    ],
  },
  {
    name: "INTERFACES & SPECIFICATIONS",
    items: [
      { id: "api-reference", label: "REST API Reference", iconName: "Code2" },
      { id: "data-contracts", label: "Data Contracts", iconName: "FileCode" },
      { id: "configuration", label: "Configuration & Env", iconName: "Radio" },
    ],
  },
  {
    name: "RESEARCH & REFERENCE",
    items: [
      { id: "threat-model", label: "Threat Model", iconName: "ShieldAlert" },
      { id: "eval-results", label: "Evaluation Results", iconName: "BarChart3" },
      { id: "glossary", label: "Glossary", iconName: "BookOpen" },
      { id: "faq", label: "FAQ", iconName: "HelpCircle" },
      { id: "reproduce", label: "Cite & Reproduce", iconName: "Terminal" },
    ],
  },
];

export const DOC_ARTICLES: Record<string, DocArticle> = {
  overview: {
    id: "overview",
    category: "PLATFORM",
    categoryTitle: "DOCUMENTATION HOME",
    subcategory: "GETTING STARTED",
    title: "HelixSign Documentation",
    readingTime: "3 min read",
    lead: "HelixSign embeds cryptographic ownership watermarks inside coding DNA sequences without changing the translated protein, and also provides browser tools for file-to-DNA, image, and audio steganography.",
    badges: ["For: Users & Researchers", "RS(16,8) GF(2⁸)", "HKDF-SHA256", "NCBI Table 11"],
    content: {
      overviewText:
        "HelixSign writes a 64-bit provenance payload (owner, project, batch, and a 16-bit truncated HMAC) into synonymous codons of a coding sequence (CDS), wrapped in a 128-bit Reed-Solomon RS(16,8) codeword. Because every edit swaps a codon for a synonymous partner under bacterial translation table 11, the translated protein stays 100% identical across all 4,290 verified E. coli K-12 CDS (765,026 mutations in ml/artifacts/audit/protein_invariance.json). There is no standalone 'helixsign' PyPI SDK; users interact through the Next.js workspace (/stamp, /verify, /trace, /image-stego, /simulation) or the REST APIs.",
      keyPoints: [
        {
          title: "Start Here: Users",
          description:
            "Follow Quick Start Guide to run the 3 services locally, stamp your first gene (>= 600 nt, 128 eligible codons minimum), verify a read, or watermark images/audio in the browser.",
        },
        {
          title: "Start Here: Researchers",
          description:
            "Read Codon Embedding, Keys & Integrity, Error Correction, DPE & Stealth, and Steganalysis AUC for the exact maths, blind vs. oracle evaluation, and Phase 1–5 experiment numbers.",
        },
        {
          title: "Live Production vs. Research Variants",
          description:
            "The live backend stampService tiles all eligible codons using top-2 RSCU pairing (contracts/codon_ranking.json). DPE (global/gene/context/neural) and sync_hedges/DP-HEDGES live in ml/genestamp_ml/ and ml/api/serve.py.",
        },
        {
          title: "Honest Limits",
          description:
            "No wet-lab synthesis/sequencing has been run; all robustness numbers come from simulated channels. Deliberate host codon re-optimization beyond ~25% of carriers erases the RS payload (phase5_experiments.json).",
        },
      ],
      tableData: {
        headers: ["Section", "Audience", "What You Will Find"],
        rows: [
          ["PLATFORM", "Users", "Quick Start, System Architecture, HTTP & CLI usage"],
          ["PIPELINE CORE", "Researchers", "Codon embedding, HKDF/MAC, RS(16,8), alignment, DPE, AUC, media stego"],
          ["INTERFACES & SPECS", "Developers", "REST API routes, Zod/JSON data contracts, environment variables"],
          ["RESEARCH & REFERENCE", "Researchers", "Threat model, blind vs. oracle tables, glossary, FAQ, reproduction commands"],
        ],
      },
      callout: {
        type: "note",
        title: "Looking for Live Interactive Verification?",
        text: "Open /stamp, /verify, /simulation, or /research in the HelixSign console to test real payloads, channel noise, and the eight research phases.",
      },
      relatedTopics: [
        { title: "Quick Start Guide", desc: "Run ML, backend, and frontend locally in under 5 minutes.", id: "quickstart" },
        { title: "System Architecture", desc: "Request flow across frontend, Next.js backend, FastAPI ML, and SQLite.", id: "architecture" },
        { title: "Research Journey", desc: "Summary of Phases 00–07 with blind vs. oracle numbers.", id: "research-journey" },
      ],
    },
  },

  quickstart: {
    id: "quickstart",
    category: "PLATFORM",
    categoryTitle: "QUICK START GUIDE",
    subcategory: "LOCAL SETUP",
    title: "Quick Start Guide",
    readingTime: "4 min read",
    lead: "Start the ML service, Next.js backend, and Next.js frontend in three terminals, then stamp and verify a DNA coding sequence.",
    badges: ["For: Users", "HOW_TO_RUN.md", "Ports 8000 / 3001 / 3000"],
    content: {
      overviewText:
        "HelixSign runs as three processes: the FastAPI ML service on port 8000 (ml/api/serve.py), the Node/Next.js backend API on port 3001 (backend/), and the Next.js UI on port 3000 (frontend/). If you set USE_STUBS=true in backend/.env, the backend runs standalone using deterministic TypeScript stubs without Terminal 1. First-time setup requires Node 22.x (node:sqlite) and Python with ml/requirements.txt.",
      keyPoints: [
        {
          title: "Worked Example: Stamp & Verify",
          description:
            "POST /api/stamp accepts a coding sequence >= 600 nt (StampSequenceSchema) with at least 128 eligible codons (ECC_CODEWORD_BITS). It assigns 16-bit owner/project/batch codes, computes a 16-bit MAC, encodes 128 RS(16,8) bits, and returns stampedSequence plus bioStats.",
        },
        {
          title: "Common Error: 422 INSUFFICIENT_CAPACITY",
          description:
            "Occurs when eligibleCodons < 128 (ECC_CODEWORD_BITS in backend/src/core/ecc.ts). Use a longer CDS (at least ~450–600 nt depending on M/W/stop density).",
        },
        {
          title: "Common Error: Port 3000 Webpack / .next Cache",
          description:
            "If `next dev` throws MODULE_NOT_FOUND or ENOENT routes-manifest.json after a prior `next build`, run `npm run dev:restart` inside frontend/ (scripts/start-dev.js clears stale .next caches).",
        },
        {
          title: "Limits",
          description:
            "Stamping requires a CDS whose length is a multiple of 3 (A, C, G, T only). The default dev MASTER_KEY warns once if unset; always set MASTER_KEY in production.",
        },
      ],
      codeSnippets: {
        curl: `# Terminal 1: ML service (port 8000)
cd ml && .\\.venv\\Scripts\\Activate.ps1
uvicorn api.serve:app --host 127.0.0.1 --port 8000 --reload

# Terminal 2: Backend API (port 3001)
cd backend && npm run dev

# Terminal 3: Frontend UI (port 3000)
cd frontend && npm run dev

# Stamp a 600+ nt CDS (replace <CDS_600_PLUS> with A/C/G/T multiple of 3)
curl -X POST http://127.0.0.1:3001/api/stamp \\
  -H "Content-Type: application/json" \\
  -d '{"ownerName":"ApexBio","projectName":"Helios","batchName":"B1","sequence":"<CDS_600_PLUS>","host":"E. coli K-12"}'`,
        typescript: `const res = await fetch("http://127.0.0.1:3001/api/stamp", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    ownerName: "ApexBio",
    projectName: "Helios",
    batchName: "B1",
    sequence: "<CDS_600_PLUS>",
    host: "E. coli K-12",
  }),
});
const json = await res.json();
// json.data -> { stampId, stampedSequence, proteinIdentityPercent: 100, mutationsApplied, stats }`,
      },
      tableData: {
        headers: ["Service", "Directory", "Default URL", "Health Endpoint"],
        rows: [
          ["ML Inference", "ml/", "http://127.0.0.1:8000", "GET /health"],
          ["Backend API", "backend/", "http://127.0.0.1:3001", "GET /api/health"],
          ["Frontend UI", "frontend/", "http://localhost:3000", "GET /"],
        ],
      },
      callout: {
        type: "tip",
        title: "Expected Output",
        text: "GET http://127.0.0.1:3001/api/health returns status: 'ok', sqlite: 'ready', and mlService: 'connected' (or 'stub' when USE_STUBS=true).",
      },
      relatedTopics: [
        { title: "System Architecture", desc: "How frontend, backend, ML, and SQLite interact.", id: "architecture" },
        { title: "REST API Reference", desc: "Full request/response fields for all 9 backend routes.", id: "api-reference" },
        { title: "Configuration & Env", desc: "MASTER_KEY, USE_STUBS, ML_SERVICE_URL, and CORS settings.", id: "configuration" },
      ],
    },
  },

  architecture: {
    id: "architecture",
    category: "PLATFORM",
    categoryTitle: "SYSTEM ARCHITECTURE",
    subcategory: "OVERVIEW",
    title: "System Architecture",
    readingTime: "4 min read",
    lead: "HelixSign separates cryptographic key/ECC logic (Next.js backend), neural/statistical models (FastAPI ML), SQLite registry persistence, and browser UI.",
    badges: ["For: Users & Researchers", "3-Tier Architecture", "node:sqlite"],
    content: {
      overviewText:
        "The Next.js backend (backend/src/) owns MASTER_KEY, HKDF key derivation, 64-bit payload packing, Reed-Solomon RS(16,8) encoding/decoding, banded global alignment, and the SQLite registry (backend/data/helixsign.db via node:sqlite). It calls the Python FastAPI service (ml/api/serve.py) over HTTP for codon embedding (/ml/embed), extraction (/ml/extract), steganalysis (/ml/detect), channel noise (/ml/channel), DPE (/ml/dpe/*), and C1 sync HEDGES (/ml/sync/*). When USE_STUBS=true (or on Vercel without ML_SERVICE_URL), backend/src/services/mlClient.ts falls back to deterministic TypeScript implementations.",
      keyPoints: [
        {
          title: "Stamp Flow",
          description:
            "POST /api/stamp -> buildCarrierLayout (HKDF permutation) -> getOrAssignCodes -> packPayload (64 bits) -> rsEncode (128 bits, tiled) -> mlClient.embed -> protein identity check -> SQLite insertStamp.",
        },
        {
          title: "Verify & Trace Flow",
          description:
            "POST /api/verify checks exact SHA-256 match or locates the closest registry record via k-mer/similarity + banded alignment (alignToReferenceDetailed), maps carrier offsets, extracts soft bits, runs RS(16,8) decode, and verifies the 16-bit MAC. POST /api/trace compares a suspect sequence against stored stamps.",
        },
        {
          title: "Registry Persistence (SQLite)",
          description:
            "backend/src/services/sqlite.ts stores two tables: stamps (id, codes, hashes, stamped_sequence, carrier_positions, capacity, created_at) and entity_codes (deterministic 16-bit owner/project/batch mappings). On Vercel (VERCEL=1), it copies the seed DB to /tmp/helixsign.db or falls back to :memory:.",
        },
        {
          title: "Security Boundary",
          description:
            "MASTER_KEY and raw carrierPositions never leave the backend API responses. Public /api/stamp and /api/verify responses omit carrier positions (SECURITY.md).",
        },
      ],
      tableData: {
        headers: ["Layer", "Path", "Responsibilities", "Storage / Artifacts"],
        rows: [
          ["Frontend", "frontend/", "Workspace (/stamp, /verify, /trace), /simulation, /research, /image-stego", "Browser state + WebCrypto"],
          ["Backend API", "backend/src/", "HKDF, HMAC-SHA256, RS(16,8), alignment, 9 REST routes, rate limiting", "backend/data/helixsign.db"],
          ["ML Service", "ml/", "Top-2 RSCU, DPE, NMC Transformer, KmerXGBoost, 1D-CNN, sync_hedges", "ml/artifacts/*.pt, *.pkl, *.json"],
          ["Shared Contract", "contracts/", "Single source of truth for E. coli K-12 codon ranking", "contracts/codon_ranking.json"],
        ],
      },
      callout: {
        type: "note",
        title: "Stub Mode vs. Real ML",
        text: "In stub mode (USE_STUBS=true), /api/stealth returns heuristic distance-based probabilities rather than the trained KmerXGBoost/CNN models. Always run ml/api/serve.py for real ML inference.",
      },
      relatedTopics: [
        { title: "Data Contracts", desc: "Zod schemas, framing invariants, and ML/backend integration contract.", id: "data-contracts" },
        { title: "REST API Reference", desc: "Every backend route, payload schema, and error code.", id: "api-reference" },
        { title: "Configuration & Env", desc: "Environment variables controlling stubs, SQLite, and CORS.", id: "configuration" },
      ],
    },
  },

  "http-cli": {
    id: "http-cli",
    category: "PLATFORM",
    categoryTitle: "HTTP & CLI USAGE",
    subcategory: "INTERFACES",
    title: "HTTP & CLI Usage",
    readingTime: "3 min read",
    lead: "HelixSign exposes HTTP REST endpoints on port 3001 (backend) and port 8000 (ML) plus Python/Node training and test CLIs. There is no pip-installable Python SDK.",
    badges: ["For: Users & Developers", "HTTP/JSON", "CLI Scripts"],
    content: {
      overviewText:
        "All programmatic access to stamping, verification, tracing, stress testing, and attacks goes through HTTP JSON calls to the Next.js backend (http://127.0.0.1:3001/api/*) or directly to FastAPI (http://127.0.0.1:8000/ml/*). Research scripts and benchmarks run via Python CLI under ml/training/. A pip-installable `helixsign` Python SDK is not implemented in this repository (planned only).",
      keyPoints: [
        {
          title: "Backend HTTP Entry Points",
          description:
            "Use POST /api/stamp, POST /api/verify, POST /api/trace, POST /api/stealth, POST /api/stress, POST /api/attack, GET /api/benchmark, GET /api/registry, and GET /api/health.",
        },
        {
          title: "ML HTTP Entry Points",
          description:
            "FastAPI serves Swagger docs at http://127.0.0.1:8000/docs for /ml/embed, /ml/extract, /ml/detect, /ml/channel, /ml/dpe/embed, /ml/dpe/extract, /ml/sync/embed, /ml/sync/extract, and /ml/warden.",
        },
        {
          title: "Common Error: 400 VALIDATION_ERROR",
          description:
            "Backend schemas (backend/src/types/index.ts) strip whitespace, uppercase DNA, reject non-ACGT bases, and require length % 3 === 0 and length >= 600 for /api/stamp.",
        },
        {
          title: "Limits",
          description:
            "Expensive endpoints enforce process-local in-memory rate limits (backend/src/lib/rateLimit.ts): 30 req/min on /api/attack, 20 req/min on /api/stress and /api/trace.",
        },
      ],
      codeSnippets: {
        python: `# HTTP example against the running backend API (requests library)
import requests

BASE = "http://127.0.0.1:3001"
resp = requests.post(f"{BASE}/api/verify", json={"sequence": "<STAMPED_OR_NOISY_DNA>"})
print(resp.status_code, resp.json())`,
        curl: `# Check backend health
curl http://127.0.0.1:3001/api/health

# Run an attack simulation (codon_optimize at 25% intensity)
curl -X POST http://127.0.0.1:3001/api/attack \\
  -H "Content-Type: application/json" \\
  -d '{"sequence":"<STAMPED_CDS>","attackType":"codon_optimize","intensity":0.25,"seed":42}'`,
        typescript: `const res = await fetch("http://127.0.0.1:3001/api/verify", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ sequence: "<STAMPED_OR_NOISY_DNA>" }),
});
const { data } = await res.json();
console.log(data.verified, data.owner, data.proteinIdentityPercent);`,
      },
      tableData: {
        headers: ["CLI Command", "Working Dir", "Purpose"],
        rows: [
          ["npm test", "backend/", "Run Vitest unit suites (ecc, payload, crypto, attacks, services, api, crossLanguage)"],
          [".\\.venv\\Scripts\\pytest.exe -q", "ml/", "Run all 103 ML unit & FastAPI TestClient tests"],
          ["python scripts/build_codon_ranking.py", "ml/", "Regenerate contracts/codon_ranking.json from codon_usage_ecoli.json"],
          ["python training/informed_warden.py", "ml/", "Re-run the 6-scheme Kerckhoffs informed-warden benchmark"],
        ],
      },
      callout: {
        type: "caution",
        title: "No Standalone Python SDK",
        text: "Earlier docs showed `import helixsign as hs`. That package does not exist in this repo; use the HTTP examples above or import `genestamp_ml` directly inside `ml/`.",
      },
      relatedTopics: [
        { title: "REST API Reference", desc: "Full field-by-field documentation for every endpoint.", id: "api-reference" },
        { title: "Quick Start Guide", desc: "Start all three servers locally.", id: "quickstart" },
        { title: "Cite & Reproduce", desc: "Commands to reproduce Phase 1–5 experiment artifacts.", id: "reproduce" },
      ],
    },
  },

  "codon-embedding": {
    id: "codon-embedding",
    category: "PIPELINE CORE",
    categoryTitle: "CODON EMBEDDING",
    subcategory: "BIT-TO-CODON MAPPING",
    title: "Codon Manifold Embedding",
    readingTime: "5 min read",
    lead: "HelixSign maps each payload bit to one of the top two synonymous codons for an eligible amino acid under NCBI Table 11, guaranteeing 100% protein identity.",
    badges: ["For: Researchers", "contracts/codon_ranking.json", "100% Protein Identity"],
    content: {
      overviewText:
        "A codon is a 3-nucleotide triplet encoding one amino acid (or a stop signal). Because 61 sense codons encode 20 amino acids, 18 amino acids have 2 to 6 synonymous codons; only Met (M, ATG) and Trp (W, TGG) have a single codon, and stop codons (*: TAA, TAG, TGA) are excluded. Both TypeScript (backend/src/core/codons.ts) and Python (ml/genestamp_ml/embed.py) read the exact same RSCU-sorted ranking from contracts/codon_ranking.json: bit 0 selects rank[0] (most frequent E. coli K-12 codon), and bit 1 selects rank[1] (second most frequent). The verifier in backend/src/core/embed.ts assigns soft confidence +1.0 for exact rank[0]/rank[1], 0.5 for higher-rank synonyms (index % 2), and 0.0 (erasure) if a codon mutated to another amino acid or contains N.",
      keyPoints: [
        {
          title: "Protein-Invariance Proof",
          description:
            "Every eligible codon at index i encodes amino acid a_i = Table11(c_i) with |Syn(a_i)| >= 2. Embedding replaces c_i with c'_i in Syn(a_i), so Table11(c'_i) = a_i for every i. Therefore Translate(stamped) === Translate(original) identically. Verified across 4,290 E. coli K-12 CDS (765,026 mutations, 0 violations in ml/artifacts/audit/protein_invariance.json).",
        },
        {
          title: "Worked Example (sfGFP Window)",
          description:
            "From frontend/components/simulation/simulationData.ts: at codon 6 (Leu, L), CTG (rank 0) encodes bit 0 and TTA/CTC (rank 1 = CTC) encodes bit 1; at codon 8 (Thr, T), ACC (rank 0) vs. ACT (rank 1); at codon 16 (Glu, E), GAA (rank 0) vs. GAG (rank 1). Every change leaves the protein M R K G E E L F T G... untouched.",
        },
        {
          title: "Keyed Carrier Permutation & Tiling",
          description:
            "buildCarrierLayout (backend/src/core/carrier.ts) shuffles all eligible codon indices using an HMAC-DRBG seeded by deriveCarrierKey(masterKey, sequence.length). The 128-bit RS codeword repeats modulo 128 across all eligible codons (e.g., ~209 sites on sfGFP).",
        },
        {
          title: "Limits",
          description:
            "Requires >= 128 eligible codons (ECC_CODEWORD_BITS). Full-gene tiling at rank-2 increases detectability under an informed warden (0.9132 k-mer AUC at M=64; higher at M=209).",
        },
      ],
      mathFormula: {
        title: "Synonymous Bit Mapping & Tiling",
        formula: "c_i' = Syn(aa_i)[ b_{i mod 128} ],   Table11(c_i') = Table11(c_i) = aa_i",
        explanation:
          "Because c_i' belongs to the exact same synonymous family Syn(aa_i) under bacterial translation table 11, protein translation is invariant by construction. Tiling repeats the 128-bit RS(16,8) codeword across all eligible codons and soft-votes each bit modulo 128 during extraction.",
      },
      codeSnippets: {
        typescript: `import { buildCarrierLayout } from '@/core/carrier';
import { embedCodeword } from '@/core/embed';

const layout = buildCarrierLayout(sequence, masterKey);
// Optional C3/C4 guards: buildCarrierLayout(sequence, masterKey, { minGap: 2, minCodonPos: 15 })
const { stampedSequence, mutations } = embedCodeword(sequence, codewordBytes, layout.positions);`,
        python: `from genestamp_ml.bio import load_codon_usage, assert_protein_identity
from genestamp_ml.embed import embed_bits, find_eligible_positions

usage = load_codon_usage()
eligible = find_eligible_positions(cds, usage)
stamped, mutations = embed_bits(cds, bits[:len(eligible)], eligible, usage)
assert_protein_identity(cds, stamped)`,
      },
      tableData: {
        headers: ["Constant / File", "Value", "Meaning"],
        rows: [
          ["ECC_CODEWORD_BITS (ecc.ts)", "128 bits", "Minimum eligible codons required for 1 RS(16,8) tile"],
          ["contracts/codon_ranking.json", "18 amino acids", "Shared E. coli K-12 RSCU ranking (excludes M, W, *)"],
          ["protein_invariance.json", "4,290 CDS / 765,026 muts", "0 amino-acid violations observed"],
          ["Cross-language test", "crossLanguage.test.ts", "Verifies TS codons.ts matches Python embed.py bit-for-bit"],
        ],
      },
      callout: {
        type: "caution",
        title: "Codon Table Compatibility",
        text: "Changing contracts/codon_ranking.json invalidates stamps created with an older codon pairing. Keep the shared contract synchronized across backend and ML.",
      },
      relatedTopics: [
        { title: "Keys & Integrity", desc: "How HKDF and HMAC-SHA256 protect carriers and payloads.", id: "keys-integrity" },
        { title: "Error Correction", desc: "GF(256) RS(16,8) codeword layout and tolerance.", id: "error-correction" },
        { title: "DPE & Stealth", desc: "Distribution-preserving embedding to reduce detector AUC.", id: "dpe-embedder" },
      ],
    },
  },

  "keys-integrity": {
    id: "keys-integrity",
    category: "PIPELINE CORE",
    categoryTitle: "KEYS & INTEGRITY",
    subcategory: "CRYPTOGRAPHY",
    title: "Keys & Integrity",
    readingTime: "4 min read",
    lead: "HKDF-SHA256 derives independent keys for carrier placement and per-owner payload MACs, preventing unauthorized reading or forgery without MASTER_KEY.",
    badges: ["For: Researchers", "RFC 5869 HKDF", "HMAC-SHA256", "backend/src/core/crypto.ts"],
    content: {
      overviewText:
        "HelixSign derives all keys from a single 32-byte MASTER_KEY environment variable (64 hex chars, or SHA-256 of any non-empty string). Two domain-separated HKDF-SHA256 keys are used (backend/src/core/crypto.ts): (1) deriveCarrierKey uses salt 'HelixSign-Carrier-Salt-v1' and info 'HelixSign-Carrier-v1|length=<N>' to seed an HMAC-DRBG Fisher-Yates shuffle of eligible codons; (2) deriveOwnerKey uses salt=uint16(ownerCode) and info='HelixSign-Carrier-v1' to compute a 16-bit truncated HMAC-SHA256 with prefix 'HelixSign-Payload-MAC-v1' over the first 6 payload bytes.",
      keyPoints: [
        {
          title: "What MASTER_KEY Protects",
          description:
            "Without MASTER_KEY, an outsider cannot reproduce the carrier permutation (requires deriveCarrierKey) and cannot forge a valid 16-bit MAC (requires deriveOwnerKey). Note: the 6-byte owner/project/batch codes are authenticated, NOT encrypted.",
        },
        {
          title: "Worked Example: 64-bit Payload Layout",
          description:
            "Bytes 0–1: ownerCode (uint16 BE). Bytes 2–3: projectCode (uint16 BE). Bytes 4–5: batchCode (uint16 BE). Bytes 6–7: truncatedHmac16(ownerKey, bytes[0..5]). Total = 8 bytes = 64 bits (PAYLOAD_BYTES in payload.ts).",
        },
        {
          title: "Why Carrier Key Uses Sequence Length, Not Owner Code",
          description:
            "During verification, the verifier does not yet know ownerCode until it extracts and RS-decodes the payload. Seeding the carrier shuffle with MASTER_KEY and referenceSequence.length lets the verifier locate carriers before decoding ownerCode.",
        },
        {
          title: "Key Rotation & Limits",
          description:
            "Rotating MASTER_KEY invalidates verification of previously stamped sequences unless old keys are retained for lookup. A 16-bit MAC has a 1-in-65,536 (2^-16) random-collision probability per trial, which is why constantTimeEqual16 is paired with registry hash/sequence checks.",
        },
      ],
      mathFormula: {
        title: "HKDF Key Derivation & MAC",
        formula: "K_carrier = HKDF-SHA256(MASTER_KEY, salt='HelixSign-Carrier-Salt-v1', info='HelixSign-Carrier-v1|length='||N)\nMAC_16 = HMAC-SHA256(K_owner, 'HelixSign-Payload-MAC-v1' || owner || project || batch)[0..1]",
        explanation:
          "Domain separation strings are versioned ('-v1') so future key schedules can evolve without silently colliding with existing stamps. Constant-time comparison (timingSafeEqual) prevents timing side-channels on MAC checks.",
      },
      codeSnippets: {
        typescript: `import { deriveCarrierKey, deriveOwnerKey, truncatedHmac16 } from '@/core/crypto';
import { packPayload, verifyPayloadMac } from '@/core/payload';

// MASTER_KEY comes from process.env.MASTER_KEY (never hardcode in source)
const payload = packPayload({ ownerCode: 1042, projectCode: 201, batchCode: 7 }, masterKey);
const isValid = verifyPayloadMac(payload, masterKey); // constant-time 16-bit MAC check`,
      },
      tableData: {
        headers: ["Constant (crypto.ts / payload.ts)", "Value", "Purpose"],
        rows: [
          ["HKDF_INFO", "'HelixSign-Carrier-v1'", "HKDF info string for key derivation"],
          ["CARRIER_SALT", "'HelixSign-Carrier-Salt-v1'", "HKDF salt for carrier permutation key"],
          ["MAC_CONTEXT", "'HelixSign-Payload-MAC-v1'", "Domain prefix inside truncatedHmac16"],
          ["PAYLOAD_BYTES / PAYLOAD_BITS", "8 bytes / 64 bits", "owner(16) + project(16) + batch(16) + MAC(16)"],
        ],
      },
      callout: {
        type: "caution",
        title: "Development Key Warning",
        text: "If MASTER_KEY is unset, getMasterKey() derives a deterministic development key and logs a warning. Always set a 64-hex-character MASTER_KEY in production.",
      },
      relatedTopics: [
        { title: "Threat Model", desc: "What the 16-bit MAC and secret carriers defend against.", id: "threat-model" },
        { title: "Error Correction", desc: "How RS(16,8) wraps the 8-byte payload into 16 bytes.", id: "error-correction" },
        { title: "Configuration & Env", desc: "How to configure MASTER_KEY safely.", id: "configuration" },
      ],
    },
  },

  "error-correction": {
    id: "error-correction",
    category: "PIPELINE CORE",
    categoryTitle: "ERROR CORRECTION",
    subcategory: "REED-SOLOMON GF(256)",
    title: "Error Correction",
    readingTime: "4 min read",
    lead: "HelixSign wraps the 8-byte payload in a systematic Reed-Solomon RS(16,8) code over GF(2⁸), correcting up to 4 symbol errors or 8 known erasures per 128-bit tile.",
    badges: ["For: Researchers", "RS(16,8)", "GF(2⁸) 0x11d", "backend/src/core/ecc.ts"],
    content: {
      overviewText:
        "Both TypeScript (backend/src/core/ecc.ts) and Python (ml/genestamp_ml/codec.py and sync_hedges.py) implement identical systematic Reed-Solomon RS(16,8) over GF(2⁸) using primitive polynomial x⁸ + x⁴ + x³ + x² + 1 (0x11d), generator alpha = 2, and first consecutive root alpha⁰ = 1. Eight data bytes plus 8 trailing parity bytes form a 16-byte (128-bit) codeword. When a sequence has more than 128 eligible codons, the codeword tiles modulo 128 and the decoder soft-aggregates bit confidences across tiles before RS decoding.",
      keyPoints: [
        {
          title: "Substitution vs. Erasure Capacity",
          description:
            "Per 16-byte codeword, RS(16,8) satisfies 2t + e <= 8 (ECC_PARITY_BYTES = 8): it corrects up to t = 4 unknown corrupted bytes, or up to e = 8 known erased bytes (e.g., deleted/ambiguous codons marked with confidence 0.0).",
        },
        {
          title: "Why Indels Break Standard Tiled RS",
          description:
            "Under 5% random point substitutions, raw bit recovery is 92.9% (noise_benchmark.json) and RS(16,8) recovers the payload cleanly. Under 0.5% combined indels without alignment or HEDGES, unaligned raw recovery drops to 16.8% because one shift corrupts every downstream byte.",
        },
        {
          title: "C1 Erasure-Aware RS + HEDGES",
          description:
            "In ml/genestamp_ml/sync_hedges.py, rs_decode_with_confidence_erasures tries hard RS decode first, then iteratively marks the 2, 4, or 6 lowest-confidence bytes from the HEDGES beam decoder as erasures—pushing 0.5% indel post-RS recovery to 80.67% (121/150, oracle) and 68.7% (blind).",
        },
        {
          title: "Worked Test Vector (INTEGRATION_CONTRACT.md)",
          description:
            "For RS(16,8) over GF(256) with 0x11d and consecutive roots alpha^0..alpha^7, any 8-byte payload produces 8 deterministic parity bytes appended at indices 8..15, verified byte-for-byte between ecc.ts and codec.py.",
        },
      ],
      mathFormula: {
        title: "RS(16,8) Error-and-Erasure Bound",
        formula: "2t + e <= ECC_PARITY_BYTES = 8   (over GF(2^8), p(x) = 0x11d, alpha = 2)",
        explanation:
          "t is the number of unknown byte errors and e is the number of known byte erasures. Each byte holds 8 carrier bits; a single bit flip inside a byte counts as 1 byte error.",
      },
      codeSnippets: {
        typescript: `import { ECC_PARITY_BYTES, rsDecode, rsEncode } from '@/core/ecc';

const codeword = rsEncode(payload8Bytes, ECC_PARITY_BYTES); // 16 bytes (128 bits)
const { data, errorsCorrected } = rsDecode(noisyCodeword, ECC_PARITY_BYTES, erasureIndices);`,
        python: `from genestamp_ml.sync_hedges import rs_encode_16_8, rs_decode_16_8, rs_decode_with_confidence_erasures

cw = rs_encode_16_8(payload_8_bytes)  # 16 bytes
recovered = rs_decode_with_confidence_erasures(decoded_bits, confidences, max_erasure_bytes=6)`,
      },
      tableData: {
        headers: ["Parameter", "Value", "Source"],
        rows: [
          ["ECC_DATA_BYTES / ECC_PARITY_BYTES", "8 / 8 bytes", "backend/src/core/ecc.ts"],
          ["ECC_CODEWORD_BYTES / BITS", "16 bytes / 128 bits", "backend/src/core/ecc.ts"],
          ["ECC_MAX_ERRORS", "4 bytes (with 0 erasures)", "backend/src/core/ecc.ts"],
          ["Primitive Polynomial / Alpha", "0x11d / alpha = 2", "ecc.ts & ml/INTEGRATION_CONTRACT.md"],
        ],
      },
      callout: {
        type: "note",
        title: "Indel Limit",
        text: "At 2.0% combined indels, even C1 blind post-RS recovery drops to 10.7% (12.0% oracle) in c1_blind_benchmark.json. Usable indel robustness ends near 1%.",
      },
      relatedTopics: [
        { title: "Carrier Alignment", desc: "How reference alignment turns indels into erasures.", id: "carrier-alignment" },
        { title: "Evaluation Results", desc: "Measured bit and post-RS recovery across noise rates.", id: "eval-results" },
        { title: "Data Contracts", desc: "Shared RS parameters and test vectors.", id: "data-contracts" },
      ],
    },
  },

  "carrier-alignment": {
    id: "carrier-alignment",
    category: "PIPELINE CORE",
    categoryTitle: "CARRIER ALIGNMENT",
    subcategory: "INDEL RECOVERY",
    title: "Carrier Locus Mapping & Alignment",
    readingTime: "4 min read",
    lead: "Verification recovers shifted or trimmed reads using either registry-assisted banded global alignment or blind content-anchored 5-AA carrier hashing.",
    badges: ["For: Researchers", "align.ts", "sync_hedges.py"],
    content: {
      overviewText:
        "When an observed DNA read has insertions, deletions, or trimmed ends, counting codon indices from position 0 misaligns every downstream carrier. HelixSign addresses this in two ways: (1) the production backend (backend/src/core/align.ts + verifyService.ts) looks up the closest registry reference and runs banded global alignment (MATCH=2, MISMATCH=-1, GAP=-2), mapping each reference carrier codon to its observed nucleotide start offset (or null if ruptured/deleted -> erasure); (2) the C1 research decoder (ml/genestamp_ml/sync_hedges.py) derives carrier priority from HMAC-SHA256 over local 5-amino-acid windows and uses a beam-search HEDGES decoder without needing the original nucleotide positions.",
      keyPoints: [
        {
          title: "Registry-Assisted Banded Alignment (align.ts)",
          description:
            "bandedAlignment aligns the query to the matched reference sequence within a band width, returning refToQuery offsets. Intact 3-base triplets extract directly; gapped triplets become 'N' (confidence 0.0 erasure) for RS(16,8).",
        },
        {
          title: "Content-Anchored 5-AA Windows (C1)",
          description:
            "select_content_anchored_carriers hashes (key, 5-AA window, occurrence) instead of codon index. Under 1% random base noise, carrier-set Jaccard overlap stays at 0.9280 (EXPERIMENT_REPORT.md Iter 8), and 0.95 after frame-prior fix on a 1-bp deletion (ResearchJourney Phase 03).",
        },
        {
          title: "Beam-Search Indel Decoder (decode_hedges_cds)",
          description:
            "Tracks hypotheses over (bit_index, nucleotide_pos, 6-bit prev_state) with transitions for 0-shift, ±1 bp, ±2 bp, and ±3 bp codon-level indels (beam_width=128, indel_penalty=1.35, sub_cost=1.05).",
        },
        {
          title: "Limits",
          description:
            "If an indel rate exceeds ~1–2% or a large block (> band width) is deleted without a registry reference, banded alignment throws 'no valid path within band' and blind beam search loses lock.",
        },
      ],
      mathFormula: {
        title: "Content-Anchored Carrier Tag",
        formula: "tag_i = HMAC-SHA256(key, 'anchor|' || aa[i-2..i+2] || '|' || occ)",
        explanation:
          "Because synonymous substitutions do not alter aa[i-2..i+2], carrier selection depends only on local amino-acid context and survives downstream frame shifts everywhere outside the damaged 5-AA window.",
      },
      codeSnippets: {
        typescript: `import { alignToReferenceDetailed, mapCarrierOffsets } from '@/core/align';

const alignment = alignToReferenceDetailed(referenceSequence, noisyQuery);
const offsets = mapCarrierOffsets(referenceSequence, alignment.refToQuery, layout.positions);
// offsets[k] is a nucleotide index or null (erasure) if the codon was gapped`,
        python: `from genestamp_ml.sync_hedges import select_content_anchored_carriers, decode_hedges_cds

carriers = select_content_anchored_carriers(seq, usage, key, n_carriers=160, min_gap=2)
bits, confs = decode_hedges_cds(noisy_seq, ref_aas, carriers, 128, usage, key, beam_width=128)`,
      },
      tableData: {
        headers: ["Method", "Inputs Required", "0.5% Indel Post-RS", "Source"],
        rows: [
          ["Index permutation (unaligned)", "Sequence + key", "2.0%", "c1_blind_benchmark.json"],
          ["Banded alignment (registry)", "Query + ref + key", "Recovers via erasures", "backend/src/core/align.ts"],
          ["C1 Blind HEDGES", "Noisy DNA + key only", "68.7% (93.3% @ 0.1%)", "c1_blind_benchmark.json"],
          ["C1 Oracle HEDGES", "Noisy DNA + ref AA + key", "80.67% (94.0% @ 0.1%)", "EXPERIMENT_REPORT.md Iter 3/5"],
        ],
      },
      callout: {
        type: "note",
        title: "Blind vs. Oracle Distinction",
        text: "Always distinguish blind verification (key + noisy DNA only: 68.7% at 0.5% indel) from reference-assisted oracle bounds (80.67% in Iter 3 / 72.0% in c1_blind_benchmark.json).",
      },
      relatedTopics: [
        { title: "Error Correction", desc: "How erasures from alignment feed into RS(16,8).", id: "error-correction" },
        { title: "Research Journey", desc: "Why the Phase 03 audit withdrew the initial oracle headline.", id: "research-journey" },
        { title: "Evaluation Results", desc: "Full blind vs. oracle benchmark tables.", id: "eval-results" },
      ],
    },
  },

  "dpe-embedder": {
    id: "dpe-embedder",
    category: "PIPELINE CORE",
    categoryTitle: "DPE & STEALTH",
    subcategory: "DISTRIBUTION-PRESERVING CODING",
    title: "Distribution-Preserving Embedding (DPE)",
    readingTime: "5 min read",
    lead: "DPE partitions multi-codon block outcomes into 2^t probability-balanced groups so carrier codons match host global, gene, dicodon, or neural statistics.",
    badges: ["For: Researchers", "ml/genestamp_ml/dpe.py", "ADG Grouping"],
    content: {
      overviewText:
        "Deterministic Rank-2 RSCU embedding collapses every amino acid onto two codons, creating a strong statistical footprint (0.9132 k-mer AUC under an informed warden). DPE (ml/genestamp_ml/dpe.py) replaces Rank-2 with keyed group-balanced coding: carrier sites are grouped into small blocks, block outcomes are partitioned into 2^t nearly equal-mass groups (slack_bits controls how many outcomes per group), t payload bits select the group (for lossless extraction without the key), and a keyed uniform draw samples an outcome within that group proportional to host probabilities. Four host models are supported: global, gene, context (dicodon P(c_i | c_{i-1})), and neural (MaskedCodonModel).",
      keyPoints: [
        {
          title: "Capacity vs. Stealth Trade-off",
          description:
            "Higher carrier count M and lower slack_bits increase payload capacity but make statistical anomalies easier to detect. For dpe_context (s=6), k-mer AUC rises from 0.5204 (M=8) to 0.8501 (M=128); at M=64, AUC is 0.7388 (k-mer) and 0.5590 (1D-CNN) in informed_warden_full.json.",
        },
        {
          title: "C3+C4 Guards (Spaced Carriers & 5'-Ramp)",
          description:
            "Enforcing min_gap >= 2 eliminates adjacent masked-carrier dicodon breaks in dpe_neural (k-mer AUC 0.7809 -> 0.7414). Skipping the first 15 codons (min_codon_pos=15) eliminates 5'-45nt GC delta (0.00%) and new 5' hairpins (0.0%).",
        },
        {
          title: "Worked Example: Block Size vs. Substitution Noise",
          description:
            "Because extract_dpe decodes each block independently, one non-synonymous mutation corrupts an entire block. Shrinking max_block from 4 to 2 (min_outcomes=4) raises 1% substitution post-RS recovery from 6.0% to 28.75% (EXPERIMENT_REPORT.md Iter 41).",
        },
        {
          title: "Limits",
          description:
            "DPE is implemented in ml/genestamp_ml/dpe.py and /ml/dpe/*, not in the default Node stampService (which uses Rank-2 RSCU). DPE alone is vulnerable to indels and host codon-optimization attacks.",
        },
      ],
      mathFormula: {
        title: "Group-Balanced Sampling Probability",
        formula: "P(outcome o | key-uniform) = 2^(-t) * (p_o / W_g)   where W_g = sum_{o in g} p_o",
        explanation:
          "When every group mass W_g equals 2^(-t), the marginal distribution over block outcomes matches the host model p_o exactly. Residual detectability is bounded by group imbalance and higher-order k-mer context beyond the host model.",
      },
      codeSnippets: {
        python: `from genestamp_ml.bio import load_codon_usage
from genestamp_ml.dpe import embed_dpe, extract_dpe, select_spaced_carriers
from genestamp_ml.embed import find_eligible_positions

usage = load_codon_usage()
elig = [p for p in find_eligible_positions(cds, usage) if p >= 15]
carriers = select_spaced_carriers(elig, key, max_carriers=64, min_gap=2)
stamped, used_bits, muts = embed_dpe(
    cds, bits, carriers, usage, key=key, mode="context",
    slack_bits=2, min_codon_pos=15, max_homopolymer_retry=4, avoid_forbidden_motifs=True
)
recovered = extract_dpe(stamped, carriers, usage, mode="context", slack_bits=2)`,
      },
      tableData: {
        headers: ["DPE Mode", "Conditioning Context", "M=64 k-mer AUC", "M=64 1D-CNN AUC"],
        rows: [
          ["dpe_global (s=6)", "Genome-wide codon frequencies", "0.8032", "0.6066"],
          ["dpe_gene (s=6)", "Non-carrier codons of target gene", "0.7962", "0.5977"],
          ["dpe_context (s=6)", "Dicodon P(c_i | c_{i-1})", "0.7388", "0.5590"],
          ["dpe_context (s=3, gap=3, pos>=15)", "Dicodon + C3/C4 guards (Phase 5B)", "0.7450", "0.5370"],
        ],
      },
      callout: {
        type: "tip",
        title: "Why Better Neural Perplexity Did Not Improve Stealth",
        text: "NMC achieves lower validation cross-entropy (1.5302 vs 1.5349 bits/site) than dicodon counts, yet scores 0.7945 k-mer AUC vs 0.7388 because adjacent masked carriers lose dicodon chaining. Spacing carriers (min_gap >= 2) fixes this.",
      },
      relatedTopics: [
        { title: "Steganalysis AUC", desc: "How k-mer XGBoost and 1D-CNN detectors are trained and scored.", id: "model-benchmarks" },
        { title: "Host Codon Viability", desc: "CAI scoring and 5'-ramp protection for translation.", id: "codon-viability" },
        { title: "Synthesis & Motifs", desc: "Homopolymer, hairpin, and forbidden-motif guards.", id: "synthesis-constraints" },
      ],
    },
  },

  "codon-viability": {
    id: "codon-viability",
    category: "PIPELINE CORE",
    categoryTitle: "HOST CODON VIABILITY",
    subcategory: "TRANSLATION & 5' RAMP",
    title: "Host Codon Viability & CAI",
    readingTime: "4 min read",
    lead: "Stamping preserves 100% amino-acid identity while tracking Codon Adaptation Index (CAI) and protecting the 5' translation initiation ramp.",
    badges: ["For: Researchers", "ml/genestamp_ml/bio.py", "compute_cai", "mrna_5prime_metrics"],
    content: {
      overviewText:
        "Synonymous substitutions do not alter the translated protein, but changing codon frequencies can shift translational elongation efficiency and 5' mRNA secondary structure. HelixSign measures host codon viability in ml/genestamp_ml/bio.py using compute_cai (geometric mean of per-codon relative adaptiveness w_i against E. coli K-12 Table 11 frequencies) and mrna_5prime_metrics over the first 45 nucleotides (nt_window=45). In Phase 5E (ml/artifacts/phase5_experiments.json), skipping the first 15 codons (min_codon_pos=15) eliminates 5'-45nt GC drift and new 5' hairpins.",
      keyPoints: [
        {
          title: "Codon Adaptation Index (compute_cai)",
          description:
            "For each amino acid, w_i = freq(codon_i) / max_synonymous_freq(aa). Overall gene CAI is the geometric mean exp(mean(log(w_i))). On 100 test genes (Phase 5E), ΔCAI is +0.0142 for Rank-2 RSCU, -0.0210 for dpe_context, -0.0209 for dpe_neural, and -0.0126 for dp_hedges_ramp.",
        },
        {
          title: "5'-Ramp Protection (min_codon_pos=15)",
          description:
            "The first 45 nt (15 codons) downstream of the start codon strongly affect ribosome initiation. Leaving positions < 15 unstamped reduces mean |ΔGC_5'-45nt| from 7.00% (shipped Rank-2) to 0.00% across dpe_context, dpe_neural, and dp_hedges_ramp.",
        },
        {
          title: "Limits",
          description:
            "The shipped Node stampService uses Rank-2 RSCU across all eligible codons without min_codon_pos=15; 5'-ramp protection is implemented in ml/genestamp_ml/dpe.py and sync_hedges.py.",
        },
      ],
      mathFormula: {
        title: "Codon Adaptation Index (CAI)",
        formula: "CAI = ( prod_{k=1..L} w_{c_k} )^(1/L),   w_c = P(c) / max_{c' ~ aa(c)} P(c')",
        explanation:
          "w_c equals 1.0 for the most frequent synonymous codon of each amino acid in the host table. Values closer to 1.0 indicate higher host codon usage alignment.",
      },
      codeSnippets: {
        python: `from genestamp_ml.bio import compute_cai, load_codon_usage, mrna_5prime_metrics, sequence_stats

usage = load_codon_usage()
cai = compute_cai(stamped_dna, usage)
ramp = mrna_5prime_metrics(stamped_dna, nt_window=45)
stats = sequence_stats(original_dna, stamped_dna, usage)`,
      },
      tableData: {
        headers: ["Scheme (100 E. coli test genes)", "ΔGC (5'-45nt)", "New 5' Hairpins", "ΔCAI"],
        rows: [
          ["HelixSign (shipped Rank-2)", "7.0%", "40%", "+0.0142"],
          ["DPE · context (pos >= 15)", "0.0%", "0%", "-0.0210"],
          ["DPE · neural (pos >= 15)", "0.0%", "0%", "-0.0209"],
          ["DP-HEDGES ramp (pos >= 15)", "0.0%", "0%", "-0.0126"],
        ],
      },
      callout: {
        type: "note",
        title: "In-Silico Metrics Only",
        text: "CAI and 5'-ramp metrics are computed in silico on E. coli K-12 coding sequences (ml/artifacts/phase5_experiments.json); wet-lab expression levels have not been measured.",
      },
      relatedTopics: [
        { title: "Synthesis & Motifs", desc: "Homopolymer runs and forbidden motif guards.", id: "synthesis-constraints" },
        { title: "DPE & Stealth", desc: "How context-conditioned sampling preserves codon stats.", id: "dpe-embedder" },
        { title: "Evaluation Results", desc: "Full Phase 5E fitness table.", id: "eval-results" },
      ],
    },
  },

  "synthesis-constraints": {
    id: "synthesis-constraints",
    category: "PIPELINE CORE",
    categoryTitle: "SYNTHESIS & MOTIFS",
    subcategory: "MANUFACTURABILITY GUARDS",
    title: "Synthesis Constraints & Motif Guards",
    readingTime: "4 min read",
    lead: "HelixSign checks homopolymer runs (>4 bp), forbidden restriction/recombination motifs, and local 5' GC/hairpin shifts for gene synthesis compatibility.",
    badges: ["For: Researchers", "ml/genestamp_ml/bio.py", "dpe.py", "Phase 5E"],
    content: {
      overviewText:
        "Commercial gene synthesis providers flag long homopolymer runs, extreme local GC% shifts, strong 5' hairpins, and specific restriction or recombination sites. ml/genestamp_ml/bio.py provides max_homopolymer_run, has_safe_homopolymer (default max_run=4), count_forbidden_motifs (FORBIDDEN_MOTIFS), and mrna_5prime_metrics. In ml/genestamp_ml/dpe.py, embed_dpe accepts max_homopolymer_retry and avoid_forbidden_motifs flags to reject candidate block encodings that introduce new synthesis defects.",
      keyPoints: [
        {
          title: "Homopolymer Guard (max_run = 4)",
          description:
            "has_safe_homopolymer(seq, max_run=4) checks that no contiguous run of A, C, G, or T exceeds 4 bases. In Phase 5E (100 test genes), new homopolymer >4 bp rates were 4% (shipped), 9% (DPE-context), 10% (DPE-neural), and 11% (DP-HEDGES ramp) when guards were not forced.",
        },
        {
          title: "Forbidden Motifs (count_forbidden_motifs)",
          description:
            "Scans for FORBIDDEN_MOTIFS in ml/genestamp_ml/bio.py (common Type IIS / cloning restriction sites and Chi recombination hotspot). embed_dpe(..., avoid_forbidden_motifs=True) retries block draws that create new motifs.",
        },
        {
          title: "Limits",
          description:
            "Default Node /api/stamp uses Rank-2 RSCU without homopolymer or motif rejection; synthesis guards live in the Python ML module (ml/genestamp_ml/bio.py and dpe.py) and are evaluated on E. coli K-12 test genes.",
        },
      ],
      codeSnippets: {
        python: `from genestamp_ml.bio import count_forbidden_motifs, has_safe_homopolymer, max_homopolymer_run

assert has_safe_homopolymer(dna, max_run=4), f"Run={max_homopolymer_run(dna)}"
motifs = count_forbidden_motifs(dna)`,
      },
      tableData: {
        headers: ["Scheme (Phase 5E, 100 genes)", "New Forbidden Motifs", "New Homopolymer > 4 bp", "Source"],
        rows: [
          ["HelixSign (shipped)", "7%", "4%", "phase5_experiments.json"],
          ["DPE · context", "11%", "9%", "phase5_experiments.json"],
          ["DPE · neural", "14%", "10%", "phase5_experiments.json"],
          ["DP-HEDGES ramp", "18%", "11%", "phase5_experiments.json"],
        ],
      },
      callout: {
        type: "note",
        title: "Trade-off With Stealth",
        text: "Context-conditioned DPE holds 5' GC and hairpins at 0.0% defect rate, while introducing more unguarded forbidden motifs (11%) and homopolymer runs (9%) unless avoid_forbidden_motifs and max_homopolymer_retry are enabled.",
      },
      relatedTopics: [
        { title: "Host Codon Viability", desc: "CAI and 5'-45nt ramp protection.", id: "codon-viability" },
        { title: "DPE & Stealth", desc: "DPE parameters including retry and motif flags.", id: "dpe-embedder" },
        { title: "Threat Model", desc: "Biosecurity screening scope and SECURITY.md.", id: "threat-model" },
      ],
    },
  },

  "model-benchmarks": {
    id: "model-benchmarks",
    category: "PIPELINE CORE",
    categoryTitle: "STEGANALYSIS BENCHMARK",
    subcategory: "INFORMED-WARDEN EVALUATION",
    title: "Steganalysis Benchmark",
    readingTime: "5 min read",
    lead: "HelixSign evaluates stealth under Kerckhoffs' principle: the detector trains on the exact same watermarking scheme it tests, using disjoint genes and independent keys.",
    badges: ["For: Researchers", "KmerXGBoost", "1D-CNN", "informed_warden_full.json"],
    content: {
      overviewText:
        "Two detectors score sequence naturalness (ml/genestamp_ml/detectors/): KmerXGBoostDetector extracts normalized overlapping 3-mer, 4-mer, and 6-mer frequencies (4,416 features) into XGBClassifier (200 trees, max_depth=6); CNNDetector passes one-hot (4, 256) bp windows through 3 Conv1D layers (32->64->128 channels) + GlobalAvgPool + Dense(64). Both are trained on the E. coli K-12 MG1655 corpus (NC_000913.3): 2,400 train, 548 validation, and 568 test genes (>= 300 bp), with zero overlap and 5 benchmark genes strictly held out (ml/artifacts/audit/split_integrity.json).",
      keyPoints: [
        {
          title: "Uninformed vs. Informed Warden Finding",
          description:
            "A detector trained on 'naive' (rarest codon) scores only 0.4806 k-mer AUC on Rank-2 RSCU ('helixsign'), looking invisible only because the detector is mis-specified. When trained on Rank-2 RSCU itself (informed warden), k-mer AUC jumps to 0.9132 and 1D-CNN to 0.7369.",
        },
        {
          title: "M=64 Benchmark vs. Live Full-Gene Stamping",
          description:
            "informed_warden_full.json benchmarks M=64 carriers. Live stampService tiles all eligible codons (~209 on sfGFP), and detectability climbs with carrier count (dpe_context s=6 rises from 0.5204 at M=8 to 0.8501 at M=128).",
        },
        {
          title: "NMC Surprisal Audit (C3)",
          description:
            "Across 568 test genes (nmc_typicality.json), mean per-site NMC surprisal is 1.5263 bits (wildtype) vs. 1.5229 bits (dpe_neural), giving 1-feature surprisal AUC = 0.5144—ruling out low-perplexity typicality as the tell.",
        },
        {
          title: "Limits",
          description:
            "In stub mode (USE_STUBS=true), POST /api/stealth does not run XGBoost or PyTorch; it computes a local heuristic score. Real AUC is a corpus-level metric, not a single-sequence confidence.",
        },
      ],
      mathFormula: {
        title: "ROC-AUC Interpretation",
        formula: "AUC = P(score(watermarked) > score(native))   [0.50 = random chance, 1.00 = perfect detection]",
        explanation:
          "An AUC near 0.50 means the detector cannot distinguish watermarked genes from native E. coli genes better than a coin flip. An AUC near 0.90–1.00 means the scheme leaves a clear statistical signature.",
      },
      codeSnippets: {
        python: `from genestamp_ml.detectors.kmer_detector import KmerXGBoostDetector
from genestamp_ml.detectors.cnn_detector import CNNDetector

kmer = KmerXGBoostDetector()
kmer.fit(train_native, train_watermarked)
metrics = kmer.evaluate(test_native, test_watermarked)  # {"auc": ..., "accuracy": ...}`,
        curl: `# Fetch the precomputed Kerckhoffs benchmark artifact from FastAPI
curl http://127.0.0.1:8000/ml/warden`,
      },
      tableData: {
        headers: ["Scheme (M=64, s=6)", "Uninformed k-mer", "Informed k-mer", "Uninformed CNN", "Informed CNN"],
        rows: [
          ["Naive (rarest codon)", "0.4701 ± 0.014", "0.9996 ± 0.000", "0.5153 ± 0.065", "0.9736 ± 0.032"],
          ["Rank-2 RSCU (helixsign)", "0.4806 ± 0.016", "0.9132 ± 0.005", "0.4824 ± 0.019", "0.7369 ± 0.029"],
          ["DPE-Global", "0.5832 ± 0.005", "0.8032 ± 0.005", "0.5051 ± 0.016", "0.6066 ± 0.021"],
          ["DPE-Gene", "0.5832 ± 0.009", "0.7962 ± 0.010", "0.5028 ± 0.011", "0.5977 ± 0.016"],
          ["DPE-Context", "0.5523 ± 0.009", "0.7388 ± 0.011", "0.5029 ± 0.018", "0.5590 ± 0.015"],
        ],
      },
      callout: {
        type: "note",
        title: "Source of Table",
        text: "All 5-scheme values above are 3-seed means (seeds 42, 100, 2026) over 568 held-out test genes from ml/artifacts/informed_warden_full.json (paper/main.tex Table I).",
      },
      relatedTopics: [
        { title: "DPE & Stealth", desc: "How group-balanced coding reduces informed-warden AUC.", id: "dpe-embedder" },
        { title: "Evaluation Results", desc: "Capacity sweep and Phase 5 combined C3+C4 numbers.", id: "eval-results" },
        { title: "Threat Model", desc: "Definition of uninformed vs. informed-warden adversaries.", id: "threat-model" },
      ],
    },
  },

  "media-encoding": {
    id: "media-encoding",
    category: "PIPELINE CORE",
    categoryTitle: "FILE, IMAGE & AUDIO",
    subcategory: "BROWSER STEGANOGRAPHY",
    title: "File-to-DNA, Image & Audio Watermarking",
    readingTime: "5 min read",
    lead: "In addition to gene watermarking, HelixSign includes browser-side File-to-DNA (XOR/Markov/rANS), Crop-Resilient Image Tiling, Pixel LSB, Polyglot Envelope, and 16-bit PCM Audio watermarking.",
    badges: ["For: Users & Researchers", "naturalDna.ts", "universalStego.ts", "audioStego.ts"],
    content: {
      overviewText:
        "Three client-side steganography engines run in the browser (using WebCrypto and HTML5 Canvas/Web Audio): (1) naturalDna.ts converts any file into synthetic DNA by whitening bytes with a passphrase keystream (XOR) and driving an Order-5 Markov rANS decoder (MAX_RUN=5, synthetic GC and CpG depletion profiles); (2) universalStego.ts embeds AES-256-GCM packets (PBKDF2-SHA256 100,000 iterations, 16-byte salt, 12-byte IV) into images via Crop-Resilient Spatial Tiling ('HLXTIL1', PNG export), Pixel LSB ('HLXLSB1', PNG export), or Universal Polyglot Containers ('HLXSTEG1'/'HELIXSIG'); (3) audioStego.ts decodes audio and embeds an AES-256-GCM payload ('HLXAUD1') into 16-bit PCM WAV LSBs.",
      keyPoints: [
        {
          title: "File-to-DNA Pipeline (naturalDna.ts)",
          description:
            "7 stages on /simulation (File to Natural DNA tab): File bytes -> XOR whitening -> Order-5 Markov profile (4^5 = 1,024 contexts, homopolymers capped at 5) -> 12-bit rANS base draw -> complementary strand -> k-mer/CpG audit -> exact reverse decode.",
        },
        {
          title: "Image Recovery Under Crop & Re-Save",
          description:
            "Crop-Resilient Spatial Tiling repeats the encrypted packet across square tiles with majority-vote folding and decodes with colorSpaceConversion: 'none' so ICC profiles do not shift pixel LSBs. Survives crops >= 1 full tile and partial scribbles/paint edits; requires lossless PNG export.",
        },
        {
          title: "Image & Audio Failure Modes",
          description:
            "Lossy JPEG/WebP re-compression or resizing destroys pixel LSBs in both Crop-Resilient and Pixel LSB modes. Similarly, lossy audio re-encoding (e.g., MP3/AAC compression after WAV export) destroys 16-bit PCM LSBs in audioStego.ts.",
        },
        {
          title: "Why JPEG File Size Grows on PNG Export",
          description:
            "Re-encoding a compressed JPEG (e.g., 151.7 KB) to lossless 32-bit RGBA PNG expands the container (~1.97 MB); the encrypted watermark packet itself is typically a few hundred bytes.",
        },
      ],
      mathFormula: {
        title: "rANS Information & AES-256-GCM Key Derivation",
        formula: "bits_spent(b) = -log2(P(b | ctx_5))   |   K_AES = PBKDF2-SHA256(passphrase, salt_16B, 100000)",
        explanation:
          "rANS spends fewer bits on common bases and more on rare ones so output base statistics match the chosen genome profile. Image and audio payloads are encrypted with AES-256-GCM before embedding.",
      },
      codeSnippets: {
        typescript: `import { fileToDna, dnaToFile, PROFILES } from '@/lib/naturalDna';
import { embedCropResilientTiles, universalExtract } from '@/lib/universalStego';

// File -> natural-looking DNA -> exact file bytes
const { bases } = fileToDna(fileBytes, "<YOUR_PASSPHRASE>", PROFILES[0]);
const recoveredBytes = dnaToFile(bases, "<YOUR_PASSPHRASE>", PROFILES[0]);`,
      },
      tableData: {
        headers: ["Engine / Mode", "Magic Header", "Survives", "Fails On"],
        rows: [
          ["File-to-DNA (naturalDna.ts)", "0x5A + 16-base trailer", "Exact byte round-trip with passphrase", "Any unaligned base edit or wrong passphrase"],
          ["Image Crop-Resilient", "HLXTIL1 (7 B)", "Crops >= 1 tile, local scribbles/edits", "JPEG/WebP lossy compression, image resizing"],
          ["Image Pixel LSB", "HLXLSB1 (7 B)", "Lossless PNG round-trip (PSNR > 55 dB)", "Any crop, resize, or lossy re-compression"],
          ["Polyglot Envelope", "HLXSTEG1 / HELIXSIG", "Native file viewers (PDF/MP4/etc.)", "Tools that strip trailing bytes after EOF"],
          ["Audio PCM LSB (audioStego.ts)", "HLXAUD1 (7 B)", "Uncompressed 16-bit PCM WAV (SNR > 90 dB)", "MP3/AAC lossy re-encoding or resampling"],
        ],
      },
      callout: {
        type: "caution",
        title: "Synthetic Genome Profiles in File-to-DNA",
        text: "The 5 genome profiles in naturalDna.ts (Human, E. coli, Yeast, Plasmodium, Streptomyces) are built from published GC, CpG, TpA, and AA/TT summary parameters, not trained on raw whole-genome FASTA.",
      },
      relatedTopics: [
        { title: "Keys & Integrity", desc: "Compare browser PBKDF2/AES-GCM with backend HKDF/MAC.", id: "keys-integrity" },
        { title: "Codon Embedding", desc: "Compare arbitrary file-to-DNA with protein-preserving CDS watermarking.", id: "codon-embedding" },
        { title: "FAQ", desc: "Common questions on PNG size expansion and crop survival.", id: "faq" },
      ],
    },
  },

  "research-journey": {
    id: "research-journey",
    category: "PIPELINE CORE",
    categoryTitle: "RESEARCH JOURNEY",
    subcategory: "EIGHT PHASES",
    title: "The Eight Research Phases",
    readingTime: "4 min read",
    lead: "A summary of the eight experimental phases on /research—from point substitutions and indel collapse through the audit, blind re-run, informed warden, and attack boundaries.",
    badges: ["For: Researchers", "Phases 00–07", "Blind vs. Oracle", "/research"],
    content: {
      overviewText:
        "HelixSign's research record spans eight phases (frontend/components/research/ResearchJourney.tsx and ml/artifacts/EXPERIMENT_REPORT.md). Phase 00 established 100.0% bit recovery at 0.1% substitution and 92.9% at 5% substitution. Phase 01 exposed indel collapse (16.8% raw recovery at 0.5% combined indels). Phase 02 introduced 5-AA content-anchored HEDGES (94.1% oracle bit recovery), which Phase 03 audited and withdrew because the decoder had been given reference amino acids and carrier positions. Phase 04 re-ran all arms blind (key + noisy DNA only): 93.3% post-RS at 0.1% indel and 68.7% at 0.5% indel. Phases 05–07 measured informed-warden AUC (0.5625 1D-CNN on DPE-Context; 0.5370 with Phase 5B guards), codon-optimization attack decay, and wet-lab fitness trade-offs.",
      keyPoints: [
        {
          title: "Phase 00–01: Substitutions Hold, Indels Break",
          description:
            "Position-indexed carriers survive 5% substitutions (92.9% raw) but fail at 0.1% insertions (28.0% raw) and 0.5% combined indels (16.8% raw, 80.0% carriers unreadable).",
        },
        {
          title: "Phase 02–04: Content Anchors, Audit & Blind Re-Run",
          description:
            "After fixing a frame-prior bug (Jaccard relock 0.32 -> 0.95 on 1-bp deletion), the blind key-only decoder recovers 68.7% of payloads at 0.5% indel (oracle: 72.0%; index baseline: 2.0%).",
        },
        {
          title: "Phase 05: Informed Warden & DP-HEDGES",
          description:
            "DPE-Context drops 1D-CNN informed AUC to 0.5590 (0.5625 in 6-scheme run; 0.5370 with Phase 5B C3+C4 guards). Parity-balanced DP-HEDGES (M=160, min_gap=2) reaches 94.4% reference-assisted post-RS at 0.1% indel with 0.6716 CNN AUC.",
        },
        {
          title: "Phase 06–07: What Still Breaks & Standing",
          description:
            "Under host codon optimization >= 25%, post-RS survival drops to 4% (HelixSign) or 0% (DPE/HEDGES). Robustness ends near 1% indels (10.7% blind post-RS at 2%).",
        },
      ],
      tableData: {
        headers: ["Phase", "Status", "Key Measured Result", "Decoder Condition"],
        rows: [
          ["00 Substitutions", "Held", "100.0% @ 0.1% sub; 92.9% @ 5% sub", "Raw bit recovery (no ECC)"],
          ["01 Indels", "Broke", "16.8% @ 0.5% combined indel", "Raw bit recovery (unaligned)"],
          ["02 Content anchors", "Novel", "94.1% bit @ 0.5% indel", "Reference-assisted oracle (later audited)"],
          ["03 The audit", "Withdrawn", "Jaccard relock 0.32 -> 0.95 on 1-bp del", "Removed reference AA/position leakage"],
          ["04 Blind re-run", "Restored", "93.3% @ 0.1% indel; 68.7% @ 0.5% indel", "Blind key-only post-RS(16,8)"],
          ["05 The warden", "Novel", "0.5590 / 0.5625 CNN AUC (DPE-Context)", "Matched informed warden (M=64, s=6)"],
          ["06 Attacks", "Broke", "4% post-RS @ 25% opt (HelixSign); 0% beyond", "Reference-assisted upper bound"],
          ["07 Standing", "Standing", "100% protein identity; 5/5 multi-host", "Simulated channel (no wet-lab yet)"],
        ],
      },
      callout: {
        type: "tip",
        title: "Interactive Timeline",
        text: "Open /research to step horizontally through Phases 00–07 and inspect every chart alongside its data source.",
      },
      relatedTopics: [
        { title: "Evaluation Results", desc: "Full numeric tables from Phases 1–5.", id: "eval-results" },
        { title: "Threat Model", desc: "What is in scope vs. out of scope.", id: "threat-model" },
        { title: "Cite & Reproduce", desc: "Commands to regenerate the benchmark JSONs.", id: "reproduce" },
      ],
    },
  },

  "api-reference": {
    id: "api-reference",
    category: "INTERFACES & SPECIFICATIONS",
    categoryTitle: "REST API REFERENCE",
    subcategory: "BACKEND ENDPOINTS",
    title: "REST API Reference",
    readingTime: "6 min read",
    lead: "Complete reference for all 9 Next.js backend routes under /api/* (port 3001), including request fields, responses, error codes, and rate limits.",
    badges: ["For: Developers", "9 Endpoints", "Zod Validated", "Port 3001"],
    content: {
      overviewText:
        "All backend routes live under backend/src/app/api/<route>/route.ts and validate inputs using Zod schemas in backend/src/types/index.ts. DNA inputs are uppercased and stripped of whitespace; non-ACGT bases fail with HTTP 400 VALIDATION_ERROR. Rate limits are enforced per client IP via backend/src/lib/rateLimit.ts.",
      keyPoints: [
        {
          title: "POST /api/stamp & POST /api/verify",
          description:
            "/api/stamp requires ownerName, projectName, batchName, sequence (ACGT, length % 3 === 0, >= 600 nt), optional host ('E. coli K-12') and geneName; returns 200 with stampId, stampedSequence, mutations, bioStats, or 422 INSUFFICIENT_CAPACITY. /api/verify takes { sequence } and returns { verified, status, owner, project, batch, similarity, aligned, macValid, errorsCorrected }.",
        },
        {
          title: "POST /api/trace & GET /api/registry",
          description:
            "POST /api/trace (limit: 20 req/min -> 429 RATE_LIMITED) takes { suspectSequence } and returns matched stampId, confidence, and mutation summary. GET /api/registry?limit=50&offset=0 (max limit 200) lists stored stamps.",
        },
        {
          title: "POST /api/stress & POST /api/attack",
          description:
            "POST /api/stress (20 req/min) takes { sequence, substitutionRate (0.001..0.05), indelRate (0..0.02), trials (1..50), seed }. POST /api/attack (30 req/min) takes { sequence, attackType ('random_mutation'|'trim_ends'|'delete_block'|'shuffle_synonymous'|'resynonymize_fraction'|'codon_optimize'), intensity (0..1), seed }.",
        },
        {
          title: "POST /api/stealth, GET /api/benchmark & GET /api/health",
          description:
            "POST /api/stealth scores { sequence, originalSequence?, payloadBits? }. GET /api/benchmark returns benchmark datasets. GET /api/health returns { status: 'ok', version, sqlite, mlService, masterKeyConfigured }.",
        },
      ],
      codeSnippets: {
        curl: `# 1. Stamp
curl -X POST http://127.0.0.1:3001/api/stamp -H "Content-Type: application/json" \\
  -d '{"ownerName":"LabA","projectName":"P1","batchName":"B1","sequence":"<CDS_600_PLUS>"}'

# 2. Verify
curl -X POST http://127.0.0.1:3001/api/verify -H "Content-Type: application/json" \\
  -d '{"sequence":"<OBSERVED_DNA>"}'

# 3. Stress test (20 req/min limit)
curl -X POST http://127.0.0.1:3001/api/stress -H "Content-Type: application/json" \\
  -d '{"sequence":"<STAMPED_CDS>","substitutionRate":0.01,"indelRate":0.001,"trials":10,"seed":42}'`,
        typescript: `// Error response shape from backend/src/lib/http.ts:
// { status: "error", error: { code: "VALIDATION_ERROR" | "INSUFFICIENT_CAPACITY" | "RATE_LIMITED" | "INTERNAL_ERROR", message: string } }
const res = await fetch("http://127.0.0.1:3001/api/registry?limit=20&offset=0");
const { data } = await res.json();`,
      },
      tableData: {
        headers: ["Method & Path", "Rate Limit", "Key Request Fields", "Error Codes"],
        rows: [
          ["POST /api/stamp", "None", "ownerName, projectName, batchName, sequence (>=600 nt)", "400 VALIDATION_ERROR, 422 INSUFFICIENT_CAPACITY"],
          ["POST /api/verify", "None", "sequence (ACGT)", "400 VALIDATION_ERROR"],
          ["POST /api/trace", "20 / min", "suspectSequence (ACGT)", "400 VALIDATION_ERROR, 429 RATE_LIMITED"],
          ["POST /api/stealth", "None", "sequence, originalSequence?, payloadBits?", "400 VALIDATION_ERROR"],
          ["POST /api/stress", "20 / min", "sequence, substitutionRate, indelRate?, trials?, seed?", "400, 422 INSUFFICIENT_CAPACITY, 429 RATE_LIMITED"],
          ["POST /api/attack", "30 / min", "sequence, attackType, intensity (0..1), seed?", "400 VALIDATION_ERROR, 429 RATE_LIMITED"],
          ["GET /api/benchmark", "None", "—", "500 INTERNAL_ERROR"],
          ["GET /api/registry", "None", "limit (1..200), offset (>=0)", "400 VALIDATION_ERROR"],
          ["GET /api/health", "None", "—", "500 INTERNAL_ERROR"],
        ],
      },
      callout: {
        type: "note",
        title: "ML Service Endpoints (Port 8000)",
        text: "When running ml/api/serve.py directly, interactive OpenAPI docs are available at http://127.0.0.1:8000/docs (including /ml/embed, /ml/extract, /ml/detect, /ml/dpe/*, and /ml/sync/*).",
      },
      relatedTopics: [
        { title: "Data Contracts", desc: "Exact Zod and ML/backend integration schemas.", id: "data-contracts" },
        { title: "HTTP & CLI Usage", desc: "Quick client snippets for calling the API.", id: "http-cli" },
        { title: "Configuration & Env", desc: "Environment variables and CORS rules.", id: "configuration" },
      ],
    },
  },

  "data-contracts": {
    id: "data-contracts",
    category: "INTERFACES & SPECIFICATIONS",
    categoryTitle: "DATA CONTRACTS",
    subcategory: "SCHEMAS & FRAMING",
    title: "Data Contracts & Provenance Schema",
    readingTime: "4 min read",
    lead: "Formal data shapes linking the Next.js backend, SQLite registry, shared codon contract, and FastAPI ML microservice.",
    badges: ["For: Developers", "ml/INTEGRATION_CONTRACT.md", "contracts/codon_ranking.json"],
    content: {
      overviewText:
        "Two contracts keep the polyglot codebase consistent: (1) contracts/codon_ranking.json, which defines the exact E. coli K-12 RSCU codon ordering shared by TypeScript and Python; and (2) ml/INTEGRATION_CONTRACT.md + backend/src/types/index.ts, which define the 64-bit payload, 128-bit RS(16,8) codeword, nucleotide start-offset extraction (carrierStartOffsets with null for erasures), and SQLite StampRecord schema.",
      keyPoints: [
        {
          title: "Strict Length Invariant (/ml/embed)",
          description:
            "len(codewordBits) must equal len(carrierPositions). No silent trailing padding is performed by FastAPI; mismatches return HTTP 400.",
        },
        {
          title: "Offset-Based Extraction (/ml/extract)",
          description:
            "Verification submits either integer codon indices (carrierPositions) or exact nucleotide start offsets (carrierStartOffsets, including non-multiples of 3 after indels and null for deleted codons, which yield confidence 0.0).",
        },
        {
          title: "SQLite Registry Schema (sqlite.ts)",
          description:
            "stamps stores id, owner_code, project_code, batch_code, owner_name, project_name, batch_name, host, gene_name, sequence_hash, original_sequence_hash, stamped_sequence, carrier_positions, capacity_used, capacity_total, and created_at.",
        },
        {
          title: "Limits",
          description:
            "carrier_positions is stored server-side in SQLite for alignment/tracing and is intentionally stripped from public API responses.",
        },
      ],
      schemaJson: `{
  "stampRequest": {
    "ownerName": "string (1..120)",
    "projectName": "string (1..120)",
    "batchName": "string (1..120)",
    "sequence": "string (ACGT, length % 3 === 0, >= 600)",
    "host": "string (default: 'E. coli K-12')",
    "geneName": "string (optional)"
  },
  "mlEmbedRequest": {
    "sequence": "string (CDS)",
    "codewordBits": "number[] (0|1, length === carrierPositions.length)",
    "carrierPositions": "number[] (0-based codon indices)",
    "host": "string"
  }
}`,
      tableData: {
        headers: ["Field", "Type", "Description"],
        rows: [
          ["ownerCode / projectCode / batchCode", "uint16 (0..65535)", "Deterministic SHA-256-seeded entity IDs in SQLite"],
          ["mac", "uint16 (16 bits)", "Truncated HMAC-SHA256 under deriveOwnerKey(MASTER_KEY, ownerCode)"],
          ["carrierStartOffsets", "(number | null)[]", "Observed nucleotide start index per carrier; null marks an erasure"],
          ["proteinIdentityPercent", "number", "100.0 when Translate(stamped) === Translate(original)"],
        ],
      },
      callout: {
        type: "note",
        title: "Cross-Language Test",
        text: "backend/tests/crossLanguage.test.ts executes Python directly to assert that TypeScript and Python produce identical codon rankings.",
      },
      relatedTopics: [
        { title: "REST API Reference", desc: "HTTP routes consuming these schemas.", id: "api-reference" },
        { title: "Codon Embedding", desc: "How contracts/codon_ranking.json maps bits.", id: "codon-embedding" },
        { title: "Error Correction", desc: "GF(256) RS(16,8) parameters and vectors.", id: "error-correction" },
      ],
    },
  },

  configuration: {
    id: "configuration",
    category: "INTERFACES & SPECIFICATIONS",
    categoryTitle: "CONFIGURATION",
    subcategory: "ENVIRONMENT VARIABLES",
    title: "Configuration & Environment",
    readingTime: "3 min read",
    lead: "Every environment variable read by backend/src/lib/env.ts, crypto.ts, sqlite.ts, and frontend/next.config.mjs, with exact defaults.",
    badges: ["For: Developers", "backend/src/lib/env.ts", "Vercel & Local"],
    content: {
      overviewText:
        "Configuration is read from environment variables (.env in backend/ and ml/, or Vercel project settings). On Vercel (VERCEL=1), HelixSign automatically switches to stub mode when ML_SERVICE_URL is unset and copies the SQLite seed database to /tmp/helixsign.db (falling back to :memory: if unavailable).",
      keyPoints: [
        {
          title: "MASTER_KEY",
          description:
            "Read in backend/src/core/crypto.ts. Accepts a 64-hex-character key (32 bytes) or any string (SHA-256 hashed). If unset, falls back to a deterministic dev seed and logs a warning.",
        },
        {
          title: "USE_STUBS & ML_SERVICE_URL",
          description:
            "Read in backend/src/lib/env.ts. ML_SERVICE_URL defaults to http://127.0.0.1:8000. USE_STUBS defaults to true on Vercel when ML_SERVICE_URL is unset; otherwise false unless set to anything other than false/0/no/off.",
        },
        {
          title: "ALLOWED_ORIGINS & FRONTEND_URL",
          description:
            "ALLOWED_ORIGINS is a comma-separated CORS allowlist (defaults to http://localhost:3000,http://127.0.0.1:3000 locally, or FRONTEND_URL / '*' on Vercel).",
        },
        {
          title: "NEXT_PUBLIC_BACKEND_URL / BACKEND_URL",
          description:
            "Read by frontend/next.config.mjs to rewrite /api/* requests from port 3000 to the backend server.",
        },
      ],
      tableData: {
        headers: ["Variable", "Default", "Service", "Behavior"],
        rows: [
          ["MASTER_KEY", "Dev fallback + warning", "backend", "32-byte key (64 hex) or SHA-256(string) for HKDF/MAC"],
          ["ML_SERVICE_URL", "http://127.0.0.1:8000", "backend", "Target FastAPI ML URL"],
          ["USE_STUBS", "false (true on Vercel w/o ML URL)", "backend", "Use local TS stubs instead of FastAPI ML"],
          ["ALLOWED_ORIGINS", "localhost:3000, 127.0.0.1:3000", "backend", "CORS origins (uses FRONTEND_URL or * on Vercel)"],
          ["HELIXSIGN_DB_PATH", "backend/data/helixsign.db", "backend", "SQLite path (/tmp/helixsign.db on VERCEL=1)"],
          ["VERCEL", "unset ('1' on Vercel)", "backend", "Enables /tmp SQLite + stub-mode defaults"],
        ],
      },
      callout: {
        type: "caution",
        title: "Keep Secrets Server-Side",
        text: "Never expose MASTER_KEY with a NEXT_PUBLIC_ prefix. Only backend/ should hold MASTER_KEY and carrier positions.",
      },
      relatedTopics: [
        { title: "Quick Start Guide", desc: "Where to place .env files locally.", id: "quickstart" },
        { title: "System Architecture", desc: "How stub mode replaces FastAPI calls.", id: "architecture" },
        { title: "Keys & Integrity", desc: "How MASTER_KEY feeds HKDF and HMAC.", id: "keys-integrity" },
      ],
    },
  },

  "threat-model": {
    id: "threat-model",
    category: "RESEARCH & REFERENCE",
    categoryTitle: "THREAT MODEL",
    subcategory: "SECURITY & BIOSECURITY",
    title: "Threat Model",
    readingTime: "4 min read",
    lead: "What an attacker is assumed to know, what HelixSign protects against, and what defeats synonymous watermarking.",
    badges: ["For: Researchers", "Kerckhoffs Model", "SECURITY.md"],
    content: {
      overviewText:
        "HelixSign follows Kerckhoffs' principle: the attacker knows the embedding algorithm, translation table, and codon ranking, and may hold previously stamped genes. Only MASTER_KEY (and thus carrier selection + MAC key) is secret. HelixSign provides provenance verification against accidental mutations, synthesis/sequencing noise, and unauthorized payload forgery—not resistance against deliberate full-gene synonymous re-synthesis.",
      keyPoints: [
        {
          title: "In Scope: Forgery & Unauthorized Extraction",
          description:
            "Without MASTER_KEY, an attacker cannot derive K_carrier to locate key-chosen sites or derive K_owner to forge a valid 16-bit HMAC over forged owner/project/batch codes.",
        },
        {
          title: "In Scope: Informed-Warden Steganalysis",
          description:
            "An informed warden trains KmerXGBoost and 1D-CNN classifiers on sequences watermarked by the target scheme (different key, disjoint genes) to test statistical detectability.",
        },
        {
          title: "Out of Scope: Host Codon Re-Optimization",
          description:
            "An attacker who re-synthesizes a gene and replaces >= 25% of codons with optimal host codons (CAI maximization) preserves the protein while destroying the watermark (4% post-RS for HelixSign, 0% for DPE/HEDGES at 25% coverage).",
        },
        {
          title: "Out of Scope: Biosecurity Evasion",
          description:
            "Per SECURITY.md, HelixSign is designed for transparent provenance, not for evading DNA synthesis screening.",
        },
      ],
      tableData: {
        headers: ["Threat / Attack", "Status", "Measured Outcome"],
        rows: [
          ["Payload forgery without MASTER_KEY", "Defended", "Blocked by HMAC-SHA256 (16-bit MAC, 2^-16 random guess)"],
          ["Point substitutions (0.1%–5%)", "Defended", "92.9%–100.0% raw carrier-bit recovery (noise_benchmark.json)"],
          ["Indels up to ~1% (with C1 blind decoder)", "Defended", "93.3% post-RS @ 0.1%, 68.7% @ 0.5% (c1_blind_benchmark.json)"],
          ["Informed-warden k-mer / CNN detection", "Mitigated by DPE", "0.5590 / 0.5370 CNN AUC (DPE-Context vs 0.7369 Rank-2)"],
          ["Codon optimization (>= 25% rewrite)", "Out of scope / breaks", "4% post-RS (HelixSign), 0% (DPE/HEDGES) in phase5_experiments.json"],
          ["Indel rates >= 2%", "Breaks", "10.7% blind post-RS recovery (c1_blind_benchmark.json)"],
        ],
      },
      callout: {
        type: "caution",
        title: "Substrate Limit",
        text: "Because synonymous codons occupy the same degrees of freedom that codon-optimization tools rewrite, no synonymous-only watermark survives full re-encoding.",
      },
      relatedTopics: [
        { title: "Steganalysis AUC", desc: "How informed wardens are trained and evaluated.", id: "model-benchmarks" },
        { title: "Keys & Integrity", desc: "Cryptographic key derivation and MAC details.", id: "keys-integrity" },
        { title: "Evaluation Results", desc: "All measured attack and noise tables.", id: "eval-results" },
      ],
    },
  },

  "eval-results": {
    id: "eval-results",
    category: "RESEARCH & REFERENCE",
    categoryTitle: "EVALUATION RESULTS",
    subcategory: "MEASURED BENCHMARKS",
    title: "Evaluation Methodology & Results",
    readingTime: "5 min read",
    lead: "Measured results across the 5 held-out E. coli K-12 genes and 568 test genes, with blind vs. oracle conditions and artifact sources labeled.",
    badges: ["For: Researchers", "EXPERIMENT_REPORT.md", "informed_warden_full.json", "c1_blind_benchmark.json"],
    content: {
      overviewText:
        "All steganalysis benchmarks use the split-verified E. coli K-12 MG1655 corpus (2,400 train / 548 val / 568 test genes >= 300 bp, ml/artifacts/audit/split_integrity.json). Robustness, indel, and attack benchmarks evaluate 5 strictly held-out test genes (b0568, b0930, b1703, b2022, b3920) across 30 trials per condition (150 trials/point) under simulated transitions/transversions and random single-base indels (ml/genestamp_ml/channel.py).",
      keyPoints: [
        {
          title: "Blind vs. Oracle Indel Recovery",
          description:
            "At 0.5% combined indels, the unaligned index-permutation baseline recovers 2.0% of payloads post-RS, the C1 blind key-only decoder recovers 68.7% (93.3% at 0.1% indel), and the reference-assisted oracle reaches 72.0% (80.67% in tuned Iter 3).",
        },
        {
          title: "Informed-Warden Capacity Sweep (dpe_context, s=6)",
          description:
            "In ml/artifacts/sweep_*.json, k-mer AUC scales with carrier count M: 0.5204 (M=8), 0.5567 (M=16), 0.6540 (M=32), 0.7388 (M=64), and 0.8501 (M=128).",
        },
        {
          title: "Phase 5 Highlights (DP-HEDGES & Block Size)",
          description:
            "DP-HEDGES (M=160, min_gap=2, reference-assisted) achieves 94.44% post-RS at 0.1% indel with 0.6716 CNN AUC (Iter 29). Reducing DPE max_block from 4 to 2 lifts 1% substitution post-RS recovery from 6.0% to 28.75% (Iter 41).",
        },
        {
          title: "Wet-Lab Fitness (Phase 5E, 100 test genes)",
          description:
            "Adding 5'-ramp protection (pos >= 15) reduces mean |ΔGC_5'-45nt| from 7.00% (Rank-2) to 0.00% and new 5' hairpins from 40.0% to 0.0% across dpe_context, dpe_neural, and dp_hedges.",
        },
      ],
      tableData: {
        headers: ["Experiment / Condition", "Metric 1", "Metric 2", "Source Artifact"],
        rows: [
          ["Rank-2 RSCU @ 5% sub (raw)", "92.9% bit rec", "100% @ 0.1% sub", "noise_benchmark.json"],
          ["Rank-2 RSCU @ 0.5% indel (raw)", "16.8% bit rec", "80.0% erased", "noise_benchmark.json"],
          ["C1 Blind HEDGES @ 0.1% / 0.5% indel", "93.3% / 68.7% RS", "Index base: 34% / 2%", "c1_blind_benchmark.json"],
          ["DP-HEDGES M=160, gap=2 @ 0.1% indel (oracle)", "97.17% bit / 94.44% RS", "0.6716 CNN AUC", "phase5_experiments.json (Iter 29)"],
          ["DPE-Context M=64, s=3, gap=3, pos>=15", "0.7450 k-mer AUC", "0.5370 CNN AUC", "phase5_experiments.json (Iter 33)"],
          ["DPE-Context max_block=2 @ 1% sub", "77.26% bit rec", "28.75% post-RS", "phase5_experiments.json (Iter 41)"],
          ["Codon-opt attack @ 25% (HelixSign / DPE)", "86.0% / 52.4% bit", "4.0% / 0.0% post-RS", "phase5_experiments.json (Iter 36–37)"],
        ],
      },
      callout: {
        type: "note",
        title: "Simulation Scope",
        text: "All figures are computed in silico on E. coli K-12 CDS; DP-HEDGES figures in Phase 5A used the reference-assisted decoder and have not yet been re-run blind.",
      },
      relatedTopics: [
        { title: "Research Journey", desc: "Narrative walkthrough of Phases 00–07.", id: "research-journey" },
        { title: "Steganalysis AUC", desc: "Detector architectures and split integrity.", id: "model-benchmarks" },
        { title: "Cite & Reproduce", desc: "Exact commands to regenerate these artifacts.", id: "reproduce" },
      ],
    },
  },

  glossary: {
    id: "glossary",
    category: "RESEARCH & REFERENCE",
    categoryTitle: "GLOSSARY",
    subcategory: "DEFINITIONS",
    title: "Glossary",
    readingTime: "4 min read",
    lead: "Plain-English definitions of every biological, cryptographic, coding, and machine-learning term used in HelixSign.",
    badges: ["For: Users & Researchers", "13 Core Terms"],
    content: {
      overviewText:
        "This glossary defines the core terms shared across the HelixSign documentation, codebase, and research benchmarks.",
      tableData: {
        headers: ["Term", "Definition"],
        rows: [
          ["Codon", "A 3-nucleotide DNA triplet (e.g., CTG) that specifies one amino acid or a stop signal during translation."],
          ["Synonymous mutation", "A nucleotide substitution inside a codon that changes the DNA triplet but encodes the exact same amino acid (100% protein identity)."],
          ["Carrier", "An eligible codon position (amino acid with >= 2 synonymous codons; excludes M, W, and stop) chosen by the key schedule to carry watermark bits."],
          ["Payload", "The 8-byte (64-bit) provenance message: 16-bit ownerCode + 16-bit projectCode + 16-bit batchCode + 16-bit truncated MAC."],
          ["ECC (RS(16,8))", "Error-Correcting Code: Reed-Solomon over GF(2⁸) adding 8 parity bytes to 8 data bytes, correcting up to 4 byte errors or 8 known erasures."],
          ["HKDF", "HMAC-based Key Derivation Function (RFC 5869) used with SHA-256 to derive independent carrier and owner keys from MASTER_KEY."],
          ["MAC", "Message Authentication Code: 16-bit truncated HMAC-SHA256 authenticating the owner, project, and batch codes."],
          ["GC content", "Percentage of Guanine (G) and Cytosine (C) bases in a DNA sequence; tracked before and after stamping in bioStats."],
          ["CpG", "A Cytosine followed by a Guanine (5'-CG-3'), which is depleted in vertebrate genomes (~0.15× random in the Human profile)."],
          ["k-mer", "A contiguous DNA substring of length k. KmerXGBoostDetector counts overlapping 3-mers, 4-mers, and 6-mers (4,416 features)."],
          ["Steganalysis", "Statistical or ML classification (here k-mer XGBoost and 1D-CNN) trained to distinguish watermarked DNA from native DNA."],
          ["Blind vs. Oracle", "Blind verification uses only the noisy DNA and secret key. Oracle evaluation gives the decoder reference amino acids or carrier positions as an upper bound."],
          ["rANS", "Range Asymmetric Numeral Systems: entropy coder used in naturalDna.ts to map uniform whitened bytes into bases matching a Markov genome model."],
        ],
      },
      relatedTopics: [
        { title: "Documentation Home", desc: "Return to the platform overview and reading paths.", id: "overview" },
        { title: "FAQ", desc: "Answers to common operational and research questions.", id: "faq" },
        { title: "Codon Embedding", desc: "See synonymous codons and carriers in code.", id: "codon-embedding" },
      ],
    },
  },

  faq: {
    id: "faq",
    category: "RESEARCH & REFERENCE",
    categoryTitle: "FAQ",
    subcategory: "QUESTIONS & ANSWERS",
    title: "Frequently Asked Questions",
    readingTime: "5 min read",
    lead: "Direct answers to common questions from users stamping constructs and researchers evaluating HelixSign.",
    badges: ["For: Users & Researchers", "12 Questions"],
    content: {
      overviewText:
        "Below are answers grounded in the current implementation on main/exp/research-iterations.",
      keyPoints: [
        {
          title: "1. Does stamping ever change the protein?",
          description:
            "No. stampService.ts asserts Translate(original) === Translate(stamped) and aborts with HTTP 500 PROTEIN_INVARIANT_VIOLATION if they differ. All 4,290 E. coli K-12 CDS passed with 0 violations.",
        },
        {
          title: "2. What is the minimum DNA length to stamp?",
          description:
            "POST /api/stamp enforces >= 600 nucleotides (StampSequenceSchema) and >= 128 eligible codons (ECC_CODEWORD_BITS) for one 128-bit RS(16,8) tile.",
        },
        {
          title: "3. Is there a pip-installable `helixsign` Python SDK?",
          description:
            "No. Use the REST API on ports 3001/8000 or import `genestamp_ml` inside the `ml/` directory.",
        },
        {
          title: "4. Why did my JPEG grow from ~150 KB to ~2 MB in Image Stego?",
          description:
            "Crop-Resilient Tiling and Pixel LSB export lossless 32-bit RGBA PNG because lossy JPEG re-compression destroys pixel LSBs. The encrypted watermark packet itself is only a few hundred bytes.",
        },
        {
          title: "5. Why did a PNG also grow slightly in Image Stego?",
          description:
            "Browser canvas.toBlob('image/png') re-encodes pixels as 32-bit RGBA with default zlib compression, which is often larger than an externally optimized PNG before any watermark bits are added.",
        },
        {
          title: "6. Why do /benchmark and live /api/stamp differ?",
          description:
            "informed_warden_full.json benchmarks M=64 carriers, whereas live stampService tiles all eligible codons (~209 on sfGFP). More carriers improve redundancy but raise informed-warden detectability.",
        },
        {
          title: "7. Does HelixSign survive insertions and deletions (indels)?",
          description:
            "Standard index-permuted tiling collapses to 2.0% post-RS at 0.5% indel. The C1 blind content-anchored HEDGES decoder recovers 93.3% post-RS at 0.1% indel and 68.7% at 0.5% indel, stopping near 1–2%.",
        },
        {
          title: "8. Can an attacker remove the watermark by codon optimization?",
          description:
            "Yes. Re-encoding >= 25% of carriers with host optimal codons preserves the protein and drops post-RS recovery to 4% (HelixSign) or 0% (DPE/HEDGES).",
        },
        {
          title: "9. Can someone extract the payload without MASTER_KEY?",
          description:
            "They cannot derive the HKDF carrier permutation or forge a valid 16-bit MAC. In DPE, extraction reads groups without the key, but carrier positions remain key-derived.",
        },
        {
          title: "10. What happens if USE_STUBS=true?",
          description:
            "The backend runs without FastAPI using deterministic TypeScript codon stubs, and /api/stealth returns heuristic distance scores instead of trained XGBoost/CNN probabilities.",
        },
        {
          title: "11. Why does GET / on port 3001 return 404?",
          description:
            "backend/ is API-only (/api/* and /health). Open http://localhost:3000 for the frontend UI and http://127.0.0.1:3001/api/health for backend status.",
        },
        {
          title: "12. Has HelixSign been tested in wet-lab DNA synthesis?",
          description:
            "Not yet. All mutation, indel, and fitness measurements are in silico simulations.",
        },
      ],
      relatedTopics: [
        { title: "Glossary", desc: "Definitions of technical terms.", id: "glossary" },
        { title: "Threat Model", desc: "Detailed attack scope and limits.", id: "threat-model" },
        { title: "Quick Start Guide", desc: "Run all three services locally.", id: "quickstart" },
      ],
    },
  },

  reproduce: {
    id: "reproduce",
    category: "RESEARCH & REFERENCE",
    categoryTitle: "CITE & REPRODUCE",
    subcategory: "REPRODUCIBILITY",
    title: "How to Cite & Reproduce",
    readingTime: "3 min read",
    lead: "Exact commands to run all unit tests, regenerate the shared codon contract, and reproduce the steganalysis, blind indel, and Phase 5 benchmarks.",
    badges: ["For: Researchers", "paper/main.tex", "ml/training/"],
    content: {
      overviewText:
        "All tables in paper/main.tex, /benchmark, and /research regenerate from scripts in ml/training/ against the split-verified E. coli K-12 dataset (ml/data/processed/ecoli_mg1655_cds_clean.csv). Outputs are written under ml/artifacts/.",
      keyPoints: [
        {
          title: "Test Suites",
          description:
            "Run `npm test` in backend/ (42 Vitest unit tests across 7 files, excluding integration.test.ts which requires live FastAPI) and `.\\.venv\\Scripts\\pytest.exe -q` in ml/ (103 tests).",
        },
        {
          title: "Regenerating Benchmark Artifacts",
          description:
            "Run `python training/informed_warden.py --out informed_warden_full.json` for the 5-scheme Kerckhoffs matrix, `python training/benchmark_c1.py` for C1 blind vs. oracle indel curves, and `python training/run_phase5_experiments.py` for Phase 5.",
        },
        {
          title: "Citing the Paper Draft",
          description:
            "Cite the IEEEtran manuscript at paper/main.tex ('Distribution-Preserving Synonymous DNA Watermarking Under Kerckhoffs Informed-Warden Steganalysis') and check ml/artifacts/EXPERIMENT_REPORT.md for Phase 1–5 extensions.",
        },
      ],
      codeSnippets: {
        curl: `# 1. Run unit tests (backend + ML)
cd backend && npx vitest run tests/ecc.test.ts tests/payload.test.ts tests/crypto.test.ts tests/attacks.test.ts tests/services.test.ts tests/api.test.ts tests/crossLanguage.test.ts
cd ../ml && .\\.venv\\Scripts\\pytest.exe -q

# 2. Rebuild shared codon ranking contract
cd ml && .\\.venv\\Scripts\\python.exe scripts/build_codon_ranking.py

# 3. Reproduce Kerckhoffs informed-warden & Phase 5 benchmarks
cd ml && .\\.venv\\Scripts\\python.exe training/informed_warden.py --out informed_warden_full.json
cd ml && .\\.venv\\Scripts\\python.exe training/run_phase5_experiments.py`,
      },
      tableData: {
        headers: ["Script (ml/)", "Output Artifact (ml/artifacts/)", "Measures"],
        rows: [
          ["training/train_detector.py", "eval_results.json, audit/split_integrity.json", "Uninformed naive vs. helixsign AUC + split audit"],
          ["training/informed_warden.py", "informed_warden_full.json", "Informed-warden 5-scheme ROC AUC (3 seeds)"],
          ["training/benchmark_c1.py", "c1_benchmark.json / c1_blind_benchmark.json", "Blind vs. oracle C1 indel bit & post-RS recovery"],
          ["training/check_nmc_typicality.py", "nmc_typicality.json", "Per-site NMC surprisal across 568 test genes"],
          ["training/run_phase5_experiments.py", "phase5_experiments.json", "DP-HEDGES, C3+C4 AUC, codon-opt attacks, fitness"],
        ],
      },
      callout: {
        type: "note",
        title: "Verify Frontend Build",
        text: "Run `cd frontend && npx tsc --noEmit && npm run build` to verify all documentation pages and routes compile cleanly.",
      },
      relatedTopics: [
        { title: "Evaluation Results", desc: "Summary of every benchmark output table.", id: "eval-results" },
        { title: "Research Journey", desc: "Phases 00–07 story and caveats.", id: "research-journey" },
        { title: "Documentation Home", desc: "Return to the docs landing page.", id: "overview" },
      ],
    },
  },
  "structure-provenance": {
    id: "structure-provenance",
    category: "PIPELINE CORE",
    categoryTitle: "Pipeline Core",
    subcategory: "3D Coordinates",
    title: "3D Structure Provenance",
    readingTime: "6 min read",
    lead: "Keyed Quantization Index Modulation (QIM) coordinate watermarking for PDB/mmCIF proteins and OBJ/STL 3D meshes with Kabsch alignment.",
    badges: ["PDB / mmCIF", "OBJ / STL", "QIM Δ=0.006 Å", "Kabsch SVD"],
    content: {
      overviewText:
        "3D Structure Provenance (frontend/lib/meshStego.ts, frontend/lib/structureFormats.ts) embeds a 96-bit ownership payload (32-bit owner ID, 32-bit unix-minutes timestamp, 32-bit truncated HMAC-SHA256 tag) directly into 3D atomic or vertex coordinates. Using HKDF-SHA256 (salt HelixSign-Mesh-v1), it derives three subkeys: selectionKey to rank carriers by immutable atomKey (chain:resSeq:resName:name:altLoc) or vertex index, directionKey for a per-carrier unit vector and dither, and macKey for authentication. Coordinates are quantized onto a step Δ = 0.006 Å lattice (max shift ±Δ/2 = ±0.003 Å), which satisfies Δ/4 > 0.0005 Å so 3-decimal PDB (%8.3f) formatting cannot flip bits. Hydrogens (element H) and solvent waters (HOH) are excluded by default. Because typical crystallographic resolution is 1.5–2.5 Å, a 0.003 Å shift is physically negligible: on 1CRN.pdb, structureFitness.ts measures rmsdAll = 0.00174 Å, phiPsiMaxDeltaDeg = 0.423°, and 0 secondary-structure changes.",
      keyPoints: [
        {
          title: "Supported File Formats (≤ 10 MB)",
          description:
            "Parses and round-trips .pdb (ATOM/HETATM fixed columns, preserving HEADER/REMARK/TER/CONECT), .cif/.mmcif (_atom_site loop), .obj (v/f lines), and ASCII .stl.",
        },
        {
          title: "Blind vs. Kabsch-Aligned Verification",
          description:
            "Blind mode reads QIM bits directly from suspect coordinates. If a reference original is provided, aligned mode runs Kabsch 3×3 SVD superposition on matched atomKeys to recover arbitrary 3D rotation and translation.",
        },
        {
          title: "Using the /mesh-stego Studio Tabs",
          description:
            "Embed stamps a structure and exports the watermarked file + JSON certificate; Extract runs blind or aligned decoding; Attack Lab & Fitness runs 19 seeded attacks, noise/crop sweeps, Ramachandran scatter, and bond-delta histograms; Architecture & Settings configure Δ, redundancy R, and carrier exclusions.",
        },
      ],
      mathFormula: {
        title: "Keyed QIM Lattice & 3-Decimal Rounding Safety",
        formula: "c' = c + (q_b(c · u_k) - c · u_k) u_k,   |Δc| ≤ Δ/2 = 0.003 Å,   Δ/4 = 0.0015 Å > 0.0005 Å",
        explanation:
          "Each carrier projects its coordinate onto a keyed unit vector u_k, snaps to the nearest lattice point for bit b ∈ {0, 1} with step Δ = 0.006 Å, and protects the 96-bit payload with R = max(3, floor(N / 96)) majority voting.",
      },
      tableData: {
        headers: ["Attack (1CRN.pdb / 1UBQ.pdb)", "Mode", "Outcome", "Notes from meshAttacks.test.ts"],
        rows: [
          ["rigidTransform (random R + t)", "aligned", "VERIFIED", "Recovered via Kabsch superposition against reference"],
          ["shuffleOrder / renumberSerials / stripHeaders", "blind", "VERIFIED", "Carriers keyed by atomKey, not file row or serial"],
          ["convertFormat (PDB ↔ mmCIF)", "blind", "VERIFIED", "Coordinates preserved across _atom_site round-trip"],
          ["cropFraction p=0.05, p=0.10 (1CRN)", "aligned", "VERIFIED", "R-fold majority vote tolerates partial deletion (p=0.20 on 1UBQ)"],
          ["roundDecimals(2) (0.01 Å)", "blind", "FAILS (NOT_FOUND)", "0.01 Å rounding erases a 0.006 Å QIM lattice"],
          ["gaussianNoise (sigma=0.01 Å)", "blind", "FAILS (NOT_FOUND)", "Jitter exceeds Δ/2 = 0.003 Å lattice boundary"],
          ["reEmbedWithOtherKey", "blind", "NOT_FOUND", "Second-key overwrite disrupts original carrier bits"],
        ],
      },
      callout: {
        type: "caution",
        title: "Honest Limits",
        text: "Blind mode does not survive rigid rotation/translation (use aligned mode with the reference file). Coordinate rounding to 2 decimals (0.01 Å), heavy noise (σ ≥ 0.01 Å), or molecular dynamics / structural re-refinement will erase the 0.006 Å lattice.",
      },
      relatedTopics: [
        { title: "Model Weights Fingerprinting", desc: "Spread-spectrum watermarking for .safetensors checkpoints.", id: "model-fingerprinting" },
        { title: "Keys & Integrity", desc: "HKDF-SHA256 subkey derivation and HMAC verification.", id: "keys-integrity" },
        { title: "Threat Model", desc: "Adversarial assumptions and scope across HelixSign.", id: "threat-model" },
      ],
    },
  },
  "model-fingerprinting": {
    id: "model-fingerprinting",
    category: "PIPELINE CORE",
    categoryTitle: "Pipeline Core",
    subcategory: "AI Weights",
    title: "Model Weights Fingerprinting",
    readingTime: "6 min read",
    lead: "White-box spread-spectrum projection watermarking for .safetensors checkpoints with bit-exact Python and TypeScript parity.",
    badges: ["Safetensors", "F32 / F16 / BF16", "Min-L2 Margin", "White-Box"],
    content: {
      overviewText:
        "Model Weights Fingerprinting (ml/fingerprint/fingerprint.py and frontend/lib/modelFingerprint.ts) embeds a 64-bit ownership payload (32-bit owner ID + 32-bit HMAC-SHA256 tag, repeated R = 3 times for 192 projections) into 2-D float weight matrices of .safetensors files (up to 200 MB; biases skipped). Using HKDF-SHA256 (salt HelixSign-ModelFP-v1) and a deterministic SHA-256 counter-mode PRNG, it constructs 192 sparse unit vectors X_j (k = min(n, 1024) coordinates with entries ±1/√k). Post-hoc min-L2 iteration nudges weights w += (b_j·m − X_j·w) X_j until all signed margins reach m = 0.06. On the bundled sklearn.load_digits MLP (64→64→32→10, 6,464 2-D weights), embedding yields 96.94% test accuracy before and 96.94% after (0.000 pp drop; relL2 = 0.1345, maxAbsDelta = 0.154993).",
      keyPoints: [
        {
          title: "Safetensors Only (ONNX Planned)",
          description:
            "frontend/lib/safetensors.ts parses and round-trips F32, F16, and BF16 tensors byte-identically, while listing I8/I32/I64/U8 tensors as unsupported. ONNX support is planned, not built.",
        },
        {
          title: "Cross-Language Bit-Exact Parity",
          description:
            "modelFingerprint.test.ts verifies that TypeScript (WebCrypto) produces identical projection indices, values, and payload bits to Python (ml/fingerprint/crosscheck.json), and Python's CLI verifies TS-embedded checkpoints.",
        },
        {
          title: "Using /model-fingerprint Tabs",
          description:
            "Embed fingerprints weights and inspects NetworkViewer3D, LayerTable, and live Digits MLP confusion matrices (uploaded models without a test set note that browser accuracy cannot be measured). Verify decodes suspect weights; Robustness Lab runs browser attacks + offline fine-tuning rows with TensorHeatmap and MarginHistogram.",
        },
      ],
      mathFormula: {
        title: "Min-L2 Spread-Spectrum Projection Update",
        formula: "w ← w + (b_j · m − X_j · w) X_j   whenever   b_j · (X_j · w) < m,   ||X_j||_2 = 1",
        explanation:
          "Each bit b_j ∈ {−1, +1} is spread across k = 1,024 weights so single-weight quantization or low-ratio pruning cannot flip the projection sign.",
      },
      tableData: {
        headers: ["Attack (Digits MLP, results.json)", "Source", "Test Accuracy", "Payload BER", "Verdict"],
        rows: [
          ["clean", "browser / python", "96.94%", "0.0%", "VERIFIED"],
          ["fp16_cast / bf16_cast / int8_quantize", "browser / python", "96.94%", "0.0%", "VERIFIED"],
          ["prune_magnitude (10% / 30%)", "browser / python", "96.94% / 95.83%", "0.0%", "VERIFIED"],
          ["prune_magnitude (50%)", "browser / python", "93.61%", "1.6–4.7%", "TAMPERED"],
          ["gaussian_noise (0.1 × std)", "browser / python", "96.67%", "0.0%", "VERIFIED"],
          ["gaussian_noise (0.5× / 1.0× std)", "browser / python", "73.89% / 30.00%", "10.9% / 17.2%", "NOT_FOUND"],
          ["fine_tune (50 / 200 / 1000 Adam steps)", "offline (run_experiments.py)", "96.94% / 97.22% / 96.94%", "0.0%", "VERIFIED"],
          ["wrong_key", "browser / python", "96.94%", "50.0%", "NOT_FOUND"],
        ],
      },
      callout: {
        type: "caution",
        title: "White-Box Scope & Limits",
        text: "Verification requires access to the suspect .safetensors weight file (black-box API-only probing is not implemented). Heavy full-network retraining or knowledge distillation into a fresh student architecture can remove weight-space projections.",
      },
      relatedTopics: [
        { title: "3D Structure Provenance", desc: "Coordinate-level QIM watermarking for PDB/mmCIF and OBJ/STL.", id: "structure-provenance" },
        { title: "Keys & Integrity", desc: "HKDF-SHA256 key schedule and HMAC-SHA256 tags.", id: "keys-integrity" },
        { title: "Threat Model", desc: "Adversarial assumptions and scope across HelixSign.", id: "threat-model" },
      ],
    },
  },
};
