"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Caveat } from "next/font/google";
import {
  BarChart3,
  Binary,
  Brain,
  Database,
  FileLock2,
  Fingerprint,
  KeyRound,
  LayoutDashboard,
  Pause,
  Play,
  Radar,
  RotateCcw,
  ScanSearch,
  Search,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Stamp,
  Swords,
  Waves,
  Webhook,
  Workflow,
  Zap,
  type LucideIcon,
} from "lucide-react";

const hand = Caveat({ subsets: ["latin"], weight: ["500", "700"] });

/* ------------------------------------------------------------------ */
/* Canvas geometry                                                     */
/* ------------------------------------------------------------------ */

const W = 1720;
const H = 940;
const NW = 232; // node width
const NH = 64; // node height
// 120px gutters so hop chips sit between nodes, never on them
const COL = [40, 392, 744, 1096, 1448];
// Rows 5 and 6 of the core column stay empty: stress and stealth edges pass through them to the ML column.
const ROWY = [110, 208, 306, 404, 548, 646, 744, 842];

type Tone = "blue" | "yellow" | "violet" | "green" | "red" | "gray";
const TONE: Record<Tone, { fill: string; ink: string }> = {
  blue: { fill: "#d0ebff", ink: "#1864ab" },
  yellow: { fill: "#fff3bf", ink: "#a5550a" },
  violet: { fill: "#e5dbff", ink: "#5f3dc4" },
  green: { fill: "#d3f9d8", ink: "#2b8a3e" },
  red: { fill: "#ffe3e3", ink: "#c92a2a" },
  gray: { fill: "#f1f3f5", ink: "#495057" },
};

type NodeDef = {
  id: string;
  x: number;
  y: number;
  icon: LucideIcon;
  tone: Tone;
  title: string;
  sub: string;
  file: string;
  role: string;
  facts: string[];
};

const NODES: NodeDef[] = [
  // Client
  {
    id: "ui", x: COL[0], y: ROWY[1], icon: LayoutDashboard, tone: "blue",
    title: "Workspace UI", sub: "/stamp /verify /stress",
    file: "frontend/app/(auth)/*",
    role: "Next.js App Router pages that load a construct, collect owner/project/batch names and call the backend API.",
    facts: ["Pages: stamp, verify, stress, stealth, registry", "Shows recovery, GC drift and protein identity from the API response"],
  },
  {
    id: "local", x: COL[0], y: ROWY[6], icon: FileLock2, tone: "blue",
    title: "Browser stego engine", sub: "image · audio · pdf",
    file: "frontend/lib/universalStego.ts",
    role: "Hides an encrypted payload inside an ordinary file. Runs fully in the browser: these modules make no network calls.",
    facts: ["AES-256-GCM, PBKDF2-SHA256 (100,000 iterations)", "Pixel LSB embedding for lossless images", "audioStego.ts, pdfStego.ts for the other carriers"],
  },
  {
    id: "out", x: COL[0], y: ROWY[7], icon: Sparkles, tone: "gray",
    title: "Carrier file", sub: "download · same format",
    file: "client download",
    role: "The stamped file is saved back to disk; the payload is recovered later with the same passphrase.",
    facts: ["The file still opens in normal viewers", "Wrong passphrase fails the GCM authentication tag"],
  },
  // Gateway
  {
    id: "api", x: COL[1], y: ROWY[3], icon: Webhook, tone: "yellow",
    title: "Route handlers", sub: "POST /api/* · :3001",
    file: "backend/src/app/api/*/route.ts",
    role: "Thin HTTP layer: parse JSON, validate with zod, call one service, return JSON. Errors map to typed ApiError responses.",
    facts: ["parseBody(schema) + withErrorHandling", "checkRateLimit on /stress, /attack, /trace", "Also GET /api/registry, /api/benchmark, /api/health"],
  },
  // Services
  {
    id: "s_stamp", x: COL[2], y: ROWY[0], icon: Stamp, tone: "violet",
    title: "stampService", sub: "stampSequence()",
    file: "backend/src/services/stampService.ts",
    role: "Builds the watermark and writes the record: codes → payload → RS codeword → carrier layout → ML embed → registry insert.",
    facts: ["Rejects constructs with too few carriers (CapacityError)", "Checks protein identity after embedding", "Stores the stamped sequence and carrier positions"],
  },
  {
    id: "s_verify", x: COL[2], y: ROWY[1], icon: ShieldCheck, tone: "violet",
    title: "verifyService", sub: "verifySequence()",
    file: "backend/src/services/verifyService.ts",
    role: "Exact SHA-256 hash match first, then the top 3 registry candidates (similarity ≥ 0.45), then the self-describing layout as a fallback.",
    facts: ["Aligns to the reference so indels do not shift carriers", "Decodes every tile and checks the 16-bit MAC", "Status: verified · partially_recovered · not_found"],
  },
  {
    id: "s_trace", x: COL[2], y: ROWY[2], icon: Search, tone: "violet",
    title: "traceService", sub: "runTrace()",
    file: "backend/src/services/traceService.ts",
    role: "Finds which registered stamp a suspect sequence came from and where it was changed.",
    facts: ["registry.findCandidateStamps", "alignToReference + changedRegions", "Translates both sides to report amino-acid changes"],
  },
  {
    id: "s_stealth", x: COL[2], y: ROWY[6], icon: Radar, tone: "violet",
    title: "stealthService", sub: "runStealthCheck()",
    file: "backend/src/services/stealthService.ts",
    role: "Scores how detectable a stamp is to a warden that knows the scheme, next to a naive baseline encoding.",
    facts: ["Calls /ml/naive-encode and /ml/detect", "Adds published corpus numbers from benchmark.json"],
  },
  {
    id: "s_stress", x: COL[2], y: ROWY[5], icon: Waves, tone: "violet",
    title: "stressService", sub: "runStressTest()",
    file: "backend/src/services/stressService.ts",
    role: "Pushes a stamped construct through a simulated sequencing channel and checks whether it still verifies.",
    facts: ["ML /ml/channel adds substitutions and indels", "Re-runs verifyAgainstReference on the noisy read"],
  },
  {
    id: "s_attack", x: COL[2], y: ROWY[3], icon: Swords, tone: "violet",
    title: "attackService", sub: "runAttack()",
    file: "backend/src/services/attackService.ts",
    role: "Deliberate tampering with a seeded PRNG (mulberry32) so every run is reproducible.",
    facts: ["Mutation, end trimming, block deletion", "Synonymous recode / codon optimisation / shuffle", "Then verifyAgainstReference"],
  },
  // Core
  {
    id: "payload", x: COL[3], y: ROWY[0], icon: Fingerprint, tone: "green",
    title: "Payload packer", sub: "64-bit payload + MAC",
    file: "backend/src/core/payload.ts",
    role: "Packs three 16-bit registry codes and a truncated HMAC into 8 bytes.",
    facts: ["[ owner:16 ][ project:16 ][ batch:16 ][ HMAC:16 ]", "MAC key derived per owner (deriveOwnerKey)", "Constant-time MAC compare on decode"],
  },
  {
    id: "ecc", x: COL[3], y: ROWY[1], icon: Binary, tone: "green",
    title: "Reed-Solomon RS(16,8)", sub: "GF(256) · 8 parity bytes",
    file: "backend/src/core/ecc.ts",
    role: "Outer error correction: 8 data bytes become a 16-byte (128-bit) codeword.",
    facts: ["Corrects up to 4 symbol errors per tile", "rsEncode / rsDecode / isValidCodeword"],
  },
  {
    id: "carrier", x: COL[3], y: ROWY[2], icon: KeyRound, tone: "green",
    title: "Keyed carrier layout", sub: "HKDF-SHA256 · HMAC-DRBG",
    file: "backend/src/core/carrier.ts · crypto.ts",
    role: "Chooses which codons carry bits. Only a holder of the master key can find them.",
    facts: ["deriveCarrierKey(masterKey, length)", "HMAC-DRBG shuffle of synonymous codon slots", "tilePositions groups carriers into codeword tiles"],
  },
  {
    id: "align", x: COL[3], y: ROWY[3], icon: ScanSearch, tone: "green",
    title: "Banded aligner", sub: "alignToReference()",
    file: "backend/src/core/align.ts",
    role: "Re-anchors a mutated read to its registered reference so carrier offsets survive insertions and deletions.",
    facts: ["mapCarrierOffsets after alignment", "alignmentIdentity for similarity scores"],
  },
  {
    id: "attacks", x: COL[2], y: ROWY[4], icon: Shuffle, tone: "red",
    title: "Attack kit", sub: "mutate · trim · recode",
    file: "backend/src/attacks/*.ts",
    role: "Pure functions that damage a sequence the way an adversary or a bad synthesis run would.",
    facts: ["mutation.ts, trimming.ts, deletion.ts", "synonymous.ts: resynonymize, optimise, shuffle"],
  },
  // ML
  {
    id: "m_embed", x: COL[4], y: ROWY[0], icon: Zap, tone: "red",
    title: "/ml/embed", sub: "synonymous codon swap",
    file: "ml/api/serve.py · genestamp_ml/embed.py",
    role: "Writes codeword bits into the carrier codons by swapping synonymous codons. The protein stays identical.",
    facts: ["400 on invalid CDS, 422 if identity would break", "Returns bioStats.gcDelta", "Research variant: /ml/embed_dpe (distribution-preserving)"],
  },
  {
    id: "m_extract", x: COL[4], y: ROWY[1], icon: Workflow, tone: "red",
    title: "/ml/extract", sub: "read carrier bits",
    file: "ml/api/serve.py · genestamp_ml/extract.py",
    role: "Reads bits back from the carrier codons at the given positions; erased tiles are passed on to RS decoding.",
    facts: ["Also /ml/sync/extract for sync-marker recovery"],
  },
  {
    id: "m_detect", x: COL[4], y: ROWY[6], icon: Brain, tone: "red",
    title: "/ml/detect", sub: "k-mer XGBoost · 1D-CNN",
    file: "ml/genestamp_ml/detectors/*",
    role: "Steganalysis: held-out classifiers try to tell stamped from natural coding sequences.",
    facts: ["kmer_detector.py, cnn_detector.py", "/ml/naive-encode builds the baseline to compare against"],
  },
  {
    id: "m_channel", x: COL[4], y: ROWY[5], icon: Waves, tone: "red",
    title: "/ml/channel", sub: "subs + indel noise",
    file: "ml/api/serve.py · genestamp_ml/channel.py",
    role: "Simulates a sequencing channel with per-base substitution and insertion/deletion probabilities.",
    facts: ["Transitions preferred over transversions", "Seeded, so runs are reproducible"],
  },
  // Storage
  {
    id: "registry", x: COL[3], y: ROWY[4], icon: Database, tone: "gray",
    title: "SQLite registry", sub: "stamps · entity_codes",
    file: "backend/src/services/sqlite.ts · registry.ts",
    role: "The source of truth for who stamped what. Node's built-in node:sqlite (DatabaseSync).",
    facts: ["entity_codes: unique 16-bit code per owner/project/batch", "stamps: codes, names, sequence_hash, stamped sequence, carriers", "Candidate search by sequence similarity"],
  },
  {
    id: "bench", x: COL[3], y: ROWY[7], icon: BarChart3, tone: "gray",
    title: "Benchmark data", sub: "benchmark.json",
    file: "backend/src/services/benchmarkService.ts",
    role: "Published corpus-level detection and recovery numbers, bundled at build time. Also served at /benchmark.",
    facts: ["GET /api/benchmark", "Used by stealthService for scheme comparison"],
  },
];

const BY_ID = Object.fromEntries(NODES.map((n) => [n.id, n])) as Record<string, NodeDef>;

type Hop = { from: string; to: string; carry: string; note: string };
type Flow = { id: string; label: string; icon: LucideIcon; summary: string; hops: Hop[] };

const FLOWS: Flow[] = [
  {
    id: "stamp", label: "Stamp", icon: Stamp,
    summary: "Turn a coding sequence plus an owner into a stamped sequence and a registry record.",
    hops: [
      { from: "ui", to: "api", carry: "CDS + names", note: "POST /api/stamp with the sequence and owner/project/batch names." },
      { from: "api", to: "s_stamp", carry: "JSON body", note: "The handler validates the body and calls stampSequence()." },
      { from: "s_stamp", to: "payload", carry: "16-bit codes", note: "Registry assigns stable codes; the packer appends a 16-bit owner HMAC." },
      { from: "payload", to: "ecc", carry: "8 bytes", note: "Reed-Solomon adds 8 parity bytes." },
      { from: "ecc", to: "carrier", carry: "128-bit code", note: "HKDF-keyed layout picks the carrier codons and tiles them." },
      { from: "carrier", to: "m_embed", carry: "bits + slots", note: "FastAPI swaps synonymous codons at those positions." },
      { from: "m_embed", to: "registry", carry: "stamped CDS", note: "Identity is checked, then the stamp and its carriers are stored." },
    ],
  },
  {
    id: "verify", label: "Verify", icon: ShieldCheck,
    summary: "Given any sequence, recover the owner payload even after mutations or indels.",
    hops: [
      { from: "ui", to: "api", carry: "suspect CDS", note: "POST /api/verify." },
      { from: "api", to: "s_verify", carry: "sequence", note: "verifySequence() starts with a SHA-256 hash lookup." },
      { from: "s_verify", to: "registry", carry: "hash / k-mers", note: "Exact match, or the top 3 candidates with similarity ≥ 0.45." },
      { from: "registry", to: "align", carry: "reference", note: "Banded alignment maps the stored carrier offsets onto the read." },
      { from: "align", to: "m_extract", carry: "mapped slots", note: "ML reads bits back from each carrier codon." },
      { from: "m_extract", to: "ecc", carry: "noisy tiles", note: "RS decodes each tile, correcting up to 4 symbol errors." },
      { from: "ecc", to: "payload", carry: "8 bytes", note: "The MAC is checked in constant time → verified / partially_recovered / not_found." },
    ],
  },
  {
    id: "trace", label: "Trace", icon: Search,
    summary: "Find the origin of a leaked or modified construct and show what changed.",
    hops: [
      { from: "ui", to: "api", carry: "suspect CDS", note: "POST /api/trace (rate-limited)." },
      { from: "api", to: "s_trace", carry: "sequence", note: "runTrace()." },
      { from: "s_trace", to: "registry", carry: "similarity", note: "findCandidateStamps ranks registered stamps." },
      { from: "registry", to: "align", carry: "best ref", note: "Align, list changed regions and the amino-acid effect." },
    ],
  },
  {
    id: "stealth", label: "Stealth", icon: Radar,
    summary: "How visible is the watermark to a warden who knows the scheme?",
    hops: [
      { from: "ui", to: "api", carry: "CDS", note: "POST /api/stealth." },
      { from: "api", to: "s_stealth", carry: "sequence", note: "runStealthCheck()." },
      { from: "s_stealth", to: "m_detect", carry: "stamped+naive", note: "/ml/naive-encode builds a baseline; /ml/detect scores both." },
      { from: "m_detect", to: "bench", carry: "scores", note: "Per-sequence scores sit next to the published corpus numbers." },
    ],
  },
  {
    id: "stress", label: "Stress", icon: Waves,
    summary: "Simulate sequencing noise and measure whether the stamp survives.",
    hops: [
      { from: "ui", to: "api", carry: "stamp + rates", note: "POST /api/stress (rate-limited)." },
      { from: "api", to: "s_stress", carry: "config", note: "runStressTest() rebuilds the carrier layout." },
      { from: "s_stress", to: "m_channel", carry: "CDS + rates", note: "Substitutions and indels at the chosen per-base rates." },
      { from: "m_channel", to: "align", carry: "noisy read", note: "verifyAgainstReference (verifyService) aligns the damaged read to its reference." },
      { from: "align", to: "m_extract", carry: "mapped slots", note: "Bits are read back from the re-anchored carriers." },
      { from: "m_extract", to: "ecc", carry: "noisy tiles", note: "RS decoding reports how many tiles survived the channel." },
    ],
  },
  {
    id: "attack", label: "Attack", icon: Swords,
    summary: "Deliberate tampering with a reproducible seed, then recovery.",
    hops: [
      { from: "ui", to: "api", carry: "attack plan", note: "POST /api/attack (rate-limited)." },
      { from: "api", to: "s_attack", carry: "config + seed", note: "runAttack() seeds mulberry32." },
      { from: "s_attack", to: "attacks", carry: "CDS", note: "Mutate, trim, delete a block, or recode synonymously." },
      { from: "attacks", to: "align", carry: "attacked CDS", note: "verifyAgainstReference re-anchors the attacked sequence." },
      { from: "align", to: "m_extract", carry: "mapped slots", note: "Carrier bits are read back." },
      { from: "m_extract", to: "ecc", carry: "noisy tiles", note: "RS decode + MAC check say what survived the attack." },
    ],
  },
  {
    id: "local", label: "File stego", icon: FileLock2,
    summary: "Image, audio and PDF stego never touch the backend.",
    hops: [
      { from: "ui", to: "local", carry: "file + pass", note: "/image-stego, /audio-stego and /pdf-stego call browser modules directly." },
      { from: "local", to: "out", carry: "AES-GCM blob", note: "Encrypted payload is embedded and the carrier file is downloaded." },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Sketchy geometry (Excalidraw-ish, deterministic)                    */
/* ------------------------------------------------------------------ */

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296 - 0.5;
  };
}

function roughLine(x1: number, y1: number, x2: number, y2: number, r: () => number, j = 1.6) {
  const mx = (x1 + x2) / 2 + r() * j * 2;
  const my = (y1 + y2) / 2 + r() * j * 2;
  return `M${x1 + r() * j} ${y1 + r() * j} Q${mx} ${my} ${x2 + r() * j} ${y2 + r() * j}`;
}

function roughRect(x: number, y: number, w: number, h: number, seed: number, j = 1.6) {
  const r = rng(seed);
  const o = 3; // corner overshoot, like a pen stroke running past the corner
  return [
    roughLine(x - o, y, x + w + o, y, r, j),
    roughLine(x + w, y - o, x + w, y + h + o, r, j),
    roughLine(x + w + o, y + h, x - o, y + h, r, j),
    roughLine(x, y + h + o, x, y - o, r, j),
  ].join(" ");
}

type Pt = { x: number; y: number };

function edgePath(a: NodeDef, b: NodeDef) {
  let p: Pt, q: Pt, c1: Pt, c2: Pt;
  if (a.x === b.x) {
    const down = b.y > a.y;
    p = { x: a.x + NW / 2, y: down ? a.y + NH : a.y };
    q = { x: b.x + NW / 2, y: down ? b.y : b.y + NH };
    const d = Math.max(30, Math.abs(q.y - p.y) / 2);
    c1 = { x: p.x + 40, y: p.y + (down ? d : -d) };
    c2 = { x: q.x + 40, y: q.y - (down ? d : -d) };
  } else if (b.x > a.x) {
    p = { x: a.x + NW, y: a.y + NH / 2 };
    q = { x: b.x, y: b.y + NH / 2 };
    const d = Math.max(60, (q.x - p.x) / 2);
    c1 = { x: p.x + d, y: p.y };
    c2 = { x: q.x - d, y: q.y };
  } else {
    p = { x: a.x, y: a.y + NH / 2 };
    q = { x: b.x + NW, y: b.y + NH / 2 };
    const d = Math.max(60, (p.x - q.x) / 2);
    c1 = { x: p.x - d, y: p.y };
    c2 = { x: q.x + d, y: q.y };
  }
  const t = 0.5;
  const mid = {
    x: (1 - t) ** 3 * p.x + 3 * (1 - t) ** 2 * t * c1.x + 3 * (1 - t) * t ** 2 * c2.x + t ** 3 * q.x,
    y: (1 - t) ** 3 * p.y + 3 * (1 - t) ** 2 * t * c1.y + 3 * (1 - t) * t ** 2 * c2.y + t ** 3 * q.y,
  };
  return { d: `M${p.x} ${p.y} C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${q.x} ${q.y}`, p, q, mid };
}

const LANE_TOP = 40;
const LANE_BOTTOM = H - 24;
const SPLIT = ROWY[4] - 62; // core frame ends, storage frame starts
const LANES = [
  { x: COL[0] - 18, top: LANE_TOP, bottom: LANE_BOTTOM, title: "Client", tag: "Next.js · :3000", tone: "#1864ab" },
  { x: COL[1] - 18, top: LANE_TOP, bottom: LANE_BOTTOM, title: "API gateway", tag: "route handlers · :3001", tone: "#a5550a" },
  { x: COL[2] - 18, top: LANE_TOP, bottom: LANE_BOTTOM, title: "Services", tag: "backend/src/services · attacks", tone: "#5f3dc4" },
  { x: COL[3] - 18, top: LANE_TOP, bottom: SPLIT - 10, title: "Core crypto + codec", tag: "backend/src/core (TS)", tone: "#2b8a3e" },
  { x: COL[3] - 18, top: SPLIT, bottom: LANE_BOTTOM, title: "Storage", tag: "node:sqlite + JSON", tone: "#495057" },
  { x: COL[4] - 18, top: LANE_TOP, bottom: LANE_BOTTOM, title: "ML service", tag: "FastAPI · :8000", tone: "#c92a2a" },
];

const keyOf = (h: { from: string; to: string }) => `${h.from}>${h.to}`;

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export function FlowCanvas() {
  const [flowId, setFlowId] = useState("stamp");
  const [step, setStep] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState<string>("s_stamp");
  const [scale, setScale] = useState(1);
  const wrapRef = useRef<HTMLDivElement>(null);

  const flow = FLOWS.find((f) => f.id === flowId)!;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(Math.max(0.62, Math.min(1, e.contentRect.width / W))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => {
      const next = (step ?? -1) + 1;
      if (next >= flow.hops.length) {
        setPlaying(false);
        setStep(null);
      } else {
        setStep(next);
        setSelected(flow.hops[next].to);
      }
    }, step === null ? 150 : 1900);
    return () => window.clearTimeout(id);
  }, [playing, step, flow]);

  const allEdges = useMemo(() => {
    const seen = new Map<string, Hop>();
    FLOWS.forEach((f) => f.hops.forEach((h) => seen.set(keyOf(h), h)));
    return [...seen.values()];
  }, []);

  const flowNodes = new Set(flow.hops.flatMap((h) => [h.from, h.to]));
  const hopIndex = new Map(flow.hops.map((h, i) => [keyOf(h), i]));
  const activeNode = step !== null ? flow.hops[step].to : null;

  const pickFlow = (id: string) => {
    const f = FLOWS.find((x) => x.id === id)!;
    setFlowId(id);
    setStep(null);
    setPlaying(false);
    setSelected(f.hops[1]?.to ?? f.hops[0].to);
  };

  const node = BY_ID[selected];

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-xl border border-[#e5e7eb] bg-[#fafafa] p-1">
          {FLOWS.map((f) => {
            const Icon = f.icon;
            const on = f.id === flowId;
            return (
              <button
                key={f.id}
                onClick={() => pickFlow(f.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  on ? "bg-white text-[#171717] shadow-sm ring-1 ring-[#e5e7eb]" : "text-[#6b7280] hover:text-[#171717]"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${on ? "text-[#f97316]" : ""}`} strokeWidth={1.75} />
                {f.label}
              </button>
            );
          })}
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            onClick={() => {
              if (!playing && step === null) setStep(null);
              setPlaying((p) => !p);
            }}
            className="flex items-center gap-1.5 rounded-lg bg-[#171717] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#262626]"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? "Pause" : "Run request"}
          </button>
          <button
            onClick={() => {
              setPlaying(false);
              setStep(null);
            }}
            aria-label="Reset"
            className="rounded-lg border border-[#e5e7eb] p-1.5 text-[#6b7280] hover:text-[#171717]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Canvas */}
      <div ref={wrapRef} className="overflow-x-auto rounded-2xl border border-[#e5e7eb] bg-[#fcfcfb]">
        <div style={{ width: W * scale, height: H * scale }}>
          <div
            className="relative origin-top-left"
            style={{
              width: W,
              height: H,
              transform: `scale(${scale})`,
              backgroundImage: "radial-gradient(#d4d4d8 1px, transparent 1px)",
              backgroundSize: "22px 22px",
            }}
          >
            <svg width={W} height={H} className="absolute inset-0" aria-hidden>
              <defs>
                <marker id="arrow-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0 0 L10 5 L0 10 z" fill="#f97316" />
                </marker>
                <marker id="arrow-off" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M0 0 L10 5 L0 10 z" fill="#d4d4d8" />
                </marker>
              </defs>

              {/* Layer frames */}
              {LANES.map((l, i) => (
                <g key={l.title}>
                  <path d={roughRect(l.x, l.top, NW + 36, l.bottom - l.top, 97 + i * 13, 2.2)} fill="none" stroke={l.tone} strokeOpacity={0.35} strokeWidth={1.4} strokeDasharray="7 6" />
                </g>
              ))}

              {/* Edges */}
              {allEdges.map((h) => {
                const e = edgePath(BY_ID[h.from], BY_ID[h.to]);
                const idx = hopIndex.get(keyOf(h));
                const inFlow = idx !== undefined;
                const done = inFlow && step !== null && idx! < step;
                const current = inFlow && step === idx;
                const pending = inFlow && step !== null && idx! > step;
                const stroke = !inFlow ? "#e4e4e7" : pending ? "#fed7aa" : "#f97316";
                return (
                  <g key={keyOf(h)}>
                    <path
                      d={e.d}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={inFlow ? 2.2 : 1.4}
                      strokeLinecap="round"
                      strokeDasharray={inFlow && !done ? "6 7" : undefined}
                      className={inFlow && !done && !pending ? "hs-flow-dash" : undefined}
                      markerEnd={inFlow ? "url(#arrow-on)" : "url(#arrow-off)"}
                    />
                    {inFlow && (current || step === null) && (
                      <circle r={current ? 6 : 4} fill="#f97316" stroke="#fff" strokeWidth={2}>
                        <animateMotion dur={current ? "1.6s" : "2.4s"} repeatCount="indefinite" path={e.d} begin={`${(idx! * 0.3) % 2.4}s`} />
                      </circle>
                    )}
                  </g>
                );
              })}

              {/* Ports */}
              {NODES.map((n) => (
                <g key={`port-${n.id}`} opacity={flowNodes.has(n.id) ? 1 : 0.35}>
                  <circle cx={n.x} cy={n.y + NH / 2} r={4} fill="#fff" stroke="#a1a1aa" strokeWidth={1.4} />
                  <circle cx={n.x + NW} cy={n.y + NH / 2} r={4} fill="#fff" stroke="#a1a1aa" strokeWidth={1.4} />
                </g>
              ))}
            </svg>

            {/* Lane titles */}
            {LANES.map((l) => (
              <div key={l.title} className="absolute" style={{ left: l.x + 12, top: l.top + 8 }}>
                <div className={`${hand.className} text-[26px] leading-none font-bold`} style={{ color: l.tone }}>
                  {l.title}
                </div>
                <div className="mt-1 font-mono text-[10.5px] text-[#71717a]">{l.tag}</div>
              </div>
            ))}

            {/* Hop chips */}
            {flow.hops.map((h, i) => {
              const e = edgePath(BY_ID[h.from], BY_ID[h.to]);
              const dim = step !== null && i > step;
              return (
                <button
                  key={`chip-${keyOf(h)}`}
                  onClick={() => {
                    setPlaying(false);
                    setStep(i);
                    setSelected(h.to);
                  }}
                  className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap rounded-full border bg-white py-0.5 pl-0.5 pr-2 font-mono text-[10px] shadow-sm transition-opacity"
                  style={{
                    left: e.mid.x,
                    top: e.mid.y,
                    borderColor: step === i ? "#f97316" : "#fed7aa",
                    opacity: dim ? 0.45 : 1,
                    zIndex: 5,
                  }}
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#f97316] text-[9px] font-bold text-white">{i + 1}</span>
                  <span className="text-[#9a3412]">{h.carry}</span>
                </button>
              );
            })}

            {/* Nodes */}
            {NODES.map((n, i) => {
              const Icon = n.icon;
              const tone = TONE[n.tone];
              const inFlow = flowNodes.has(n.id);
              const isActive = activeNode === n.id;
              const isSel = selected === n.id;
              return (
                <button
                  key={n.id}
                  onClick={() => setSelected(n.id)}
                  className="group absolute text-left transition-all duration-300"
                  style={{ left: n.x, top: n.y, width: NW, height: NH, opacity: inFlow ? 1 : 0.38, zIndex: 4 }}
                >
                  <svg width={NW + 12} height={NH + 12} className="pointer-events-none absolute -left-1.5 -top-1.5" aria-hidden>
                    <path d={roughRect(6, 6, NW, NH, 11 + i * 7)} fill="#ffffff" stroke="none" />
                    <path d={roughRect(6, 6, NW, NH, 11 + i * 7)} fill="none" stroke={isSel || isActive ? "#f97316" : "#3f3f46"} strokeWidth={isSel || isActive ? 2 : 1.3} />
                    <path d={roughRect(6, 6, NW, NH, 503 + i * 11)} fill="none" stroke={isSel || isActive ? "#f97316" : "#3f3f46"} strokeOpacity={0.45} strokeWidth={1} />
                  </svg>
                  {isActive && <span className="pointer-events-none absolute -inset-1.5 rounded-2xl bg-[#f97316]/10 ring-2 ring-[#f97316]/30 transition-opacity duration-200" />}
                  <div className="relative flex h-full items-center gap-3 px-3">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2"
                      style={{ background: tone.fill, borderColor: tone.ink + "55" }}
                    >
                      <Icon className="h-5 w-5" style={{ color: tone.ink }} strokeWidth={1.9} />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold text-[#18181b]">{n.title}</div>
                      <div className="truncate font-mono text-[10.5px] text-[#71717a]">{n.sub}</div>
                    </div>
                  </div>
                </button>
              );
            })}

            {/* Hand-written annotations */}
            <Note x={COL[0] + 8} y={ROWY[3] + 10} rot={-2} w={180}>
              image, audio and pdf stego never leave the device ↓
            </Note>
            <Note x={COL[4] + 4} y={ROWY[2] + 24} rot={-3} w={220}>
              no ML_SERVICE_URL on Vercel? the backend falls back to deterministic stubs (USE_STUBS)
            </Note>
            <Note x={COL[4] + 8} y={ROWY[7] - 22} rot={2} w={250}>
              Python gets the sequence, bits and positions. never the master key
            </Note>
            <Note x={COL[1] + 8} y={ROWY[5]} rot={-1.5} w={190}>
              zod validates every body before a service runs
            </Note>
            <Note x={COL[2] + 8} y={ROWY[7] + 4} rot={-1} w={200}>
              each service is one plain async function
            </Note>
          </div>
        </div>
      </div>

      {/* Step list + inspector */}
      <div className="grid gap-4 md:grid-cols-[1.1fr_1fr] items-stretch">
        <div className="rounded-2xl border border-[#e5e7eb] bg-white p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-semibold text-[#171717]">{flow.label} request, hop by hop</h3>
            <span className="font-mono text-[10.5px] text-[#a1a1aa]">{flow.hops.length} hops</span>
          </div>
          <p className="mt-1 text-xs text-[#6b7280]">{flow.summary}</p>
          <ol className="mt-4 space-y-1">
            {flow.hops.map((h, i) => {
              const on = step === i;
              return (
                <li key={keyOf(h)}>
                  <button
                    onClick={() => {
                      setPlaying(false);
                      setStep(i);
                      setSelected(h.to);
                    }}
                    className={`flex w-full gap-3 rounded-lg px-2 py-2 text-left transition-colors ${on ? "bg-[#fff7ed]" : "hover:bg-[#fafafa]"}`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                        on || (step !== null && i < step) ? "bg-[#f97316] text-white" : "bg-[#f4f4f5] text-[#71717a]"
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-mono text-[11px] text-[#52525b]">
                        {BY_ID[h.from].title} <span className="text-[#f97316]">→</span> {BY_ID[h.to].title}
                      </span>
                      <span className="block text-xs text-[#6b7280]">{h.note}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="rounded-2xl border border-[#e5e7eb] bg-white p-5 flex flex-col justify-between min-h-[300px]">
          <div>
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2"
                style={{ background: TONE[node.tone].fill, borderColor: TONE[node.tone].ink + "55" }}
              >
                <node.icon className="h-5 w-5" style={{ color: TONE[node.tone].ink }} strokeWidth={1.9} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#171717] truncate">{node.title}</h3>
                <p className="truncate font-mono text-[10.5px] text-[#71717a]">{node.file}</p>
              </div>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-[#3f3f46] min-h-[40px]">{node.role}</p>
            <ul className="mt-3 space-y-1.5">
              {node.facts.map((f) => (
                <li key={f} className="flex gap-2 text-xs text-[#52525b]">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#f97316]" />
                  <span className="font-mono text-[11px]">{f}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-5 text-[11px] text-[#a1a1aa]">Click any node on the canvas to inspect it.</p>
        </div>
      </div>

      <style>{`
        .hs-flow-dash { animation: hs-dash 0.9s linear infinite; }
        @keyframes hs-dash { to { stroke-dashoffset: -26; } }
        @media (prefers-reduced-motion: reduce) {
          .hs-flow-dash { animation: none; }
        }
      `}</style>
    </div>
  );
}

function Note({ x, y, rot = 0, w = 200, children }: { x: number; y: number; rot?: number; w?: number; children: React.ReactNode }) {
  return (
    <div
      className={`${hand.className} pointer-events-none absolute text-[19px] leading-[1.1] text-[#52525b]`}
      style={{ left: x, top: y, width: w, transform: `rotate(${rot}deg)` }}
    >
      {children}
    </div>
  );
}
