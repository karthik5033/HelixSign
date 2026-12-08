"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, KeyRound, Loader2, Play } from "lucide-react";
import { SIM } from "./simulationData";
import { attemptDecode, DEMO_KEY, stampSequence, type DecodeAttempt } from "./stegoKeys";
import { BENCHMARK_PRESETS } from "@/lib/codonMetrics";
import { runStealthCheck, stampConstruct, verifyConstruct, type StealthResult, type VerifyResult } from "@/lib/mlPipelineClient";

// ---- Real data: sfGFP stamped by the backend core under the demo key (see simulationData.ts) ----
const GFP = BENCHMARK_PRESETS.find((p) => p.id === "sfgfp-cassette")!;
const ELIGIBLE = [...SIM.eligibility].flatMap((c, i) => (c === "1" ? [i] : []));
const STAMPED = stampSequence(GFP.sequence, GFP.wildtypePeptide, SIM.positions, SIM.bits);
const BIT_INDEX = new Map<number, number>(SIM.positions.map((codon, i) => [codon, i]));
const codonAt = (seq: string, i: number) => seq.slice(i * 3, i * 3 + 3);
const CHANGED = new Set(Array.from({ length: SIM.codonCount }, (_, i) => i).filter((i) => codonAt(GFP.sequence, i) !== codonAt(STAMPED, i)));
const hex16 = (v: number) => `0x${v.toString(16).toUpperCase().padStart(4, "0")}`;

// Informed-warden AUCs, mean of 3 seeds: ml/artifacts/informed_warden_v2.json (detector trained on the same scheme, other key, disjoint genes).
const WARDEN = [
  { scheme: "naive", label: "Naive (rarest codon)", kmer: 1.0, cnn: 0.982 },
  { scheme: "helixsign", label: "Rank-2 swap (live /api/stamp)", kmer: 0.914, cnn: 0.757 },
  { scheme: "dpe_global", label: "DPE, genome table", kmer: 0.805, cnn: 0.605 },
  { scheme: "dpe_gene", label: "DPE, gene table", kmer: 0.795, cnn: 0.607 },
  { scheme: "dpe_context", label: "DPE, dicodon context", kmer: 0.736, cnn: 0.563 },
  { scheme: "dpe_neural", label: "DPE, NMC Transformer", kmer: 0.794, cnn: 0.585 },
];

type Visual = "bytes" | "bits" | "eligible" | "order" | "swap" | "natural" | "detect" | "keys";
interface Step {
  short: string;
  title: string;
  body: string;
  visual: Visual;
  values: [string, string][];
}

const STEPS: Step[] = [
  {
    short: "Identity",
    title: "The owner becomes three numbers",
    visual: "bytes",
    body:
      "Stamping starts from names, not from DNA. The registry turns owner, project and batch into 16-bit codes (the first two bytes of SHA-256 over kind:name). Those six bytes are the message to hide.",
    values: [
      [`owner “${SIM.names.owner}”`, hex16(SIM.codes.ownerCode)],
      [`project “${SIM.names.project}”`, hex16(SIM.codes.projectCode)],
      [`batch “${SIM.names.batch}”`, hex16(SIM.codes.batchCode)],
    ],
  },
  {
    short: "Signature",
    title: "Sign the codes with a keyed MAC",
    visual: "bytes",
    body:
      "packPayload appends a 16-bit signature: HMAC-SHA256 over MAC_CONTEXT plus the six bytes, keyed with a per-owner key that HKDF derives from the secret master key. The result is PAYLOAD_BYTES = 8, PAYLOAD_BITS = 64. The codes are signed, not encrypted: the secret is what stops forgery.",
    values: [
      ["Payload (8 bytes)", SIM.payloadHex.join(" ")],
      ["MAC", `0x${SIM.payloadHex[6]}${SIM.payloadHex[7]}`],
      ["Owner key", "HKDF(master, salt = owner code)"],
      ["MAC_CONTEXT", "HelixSign-Payload-MAC-v1"],
    ],
  },
  {
    short: "ECC",
    title: "Wrap it in Reed–Solomon parity",
    visual: "bits",
    body:
      "rsEncode adds ECC_PARITY_BYTES = 8 to the ECC_DATA_BYTES = 8 of payload, giving a 16-byte (ECC_CODEWORD_BYTES) codeword. It survives four corrupted bytes, so the signature outlives mutations. Read MSB-first, that is 128 bits, and each bit will become one codon choice.",
    values: [
      ["Data", SIM.codewordHex.slice(0, 8).join(" ")],
      ["Parity", SIM.codewordHex.slice(8).join(" ")],
      ["Codeword", "16 bytes = 128 bits"],
      ["Ones", `${[...SIM.bits].filter((b) => b === "1").length} of 128`],
    ],
  },
  {
    short: "Hiding places",
    title: "Find codons that can hide a bit",
    visual: "eligible",
    body:
      "A bit can only hide where the genetic code gives a choice. A codon is eligible when its amino acid has at least two synonymous codons in the E. coli ranking table. Met, Trp, stop and Gly (no bit pair in the table) are skipped. Changing an eligible codon to a synonym leaves the protein untouched.",
    values: [
      ["Gene", `sfGFP, ${SIM.sequenceLength} bp, ${SIM.codonCount} codons`],
      ["Eligible codons", `${SIM.eligibleCodons}`],
      ["Needed for one copy", "128"],
    ],
  },
  {
    short: "Key → places",
    title: "The secret key decides which codons carry bits",
    visual: "order",
    body:
      "buildCarrierLayout derives a seed with HKDF(master key, salt = CARRIER_SALT, info = HKDF_INFO|length), runs an HMAC-DRBG from it and Fisher–Yates shuffles the eligible codons. Bit 0 goes to the first codon in that order, bit 1 to the second, and so on; every eligible codon is used, so 128 bits repeat across all 209. Someone without the key sees 209 equally plausible slots and no order.",
    values: [
      ["HKDF salt", "HelixSign-Carrier-Salt-v1"],
      ["HKDF info", `HelixSign-Carrier-v1|length=${SIM.sequenceLength}`],
      ["Bits 0–5 → codons", SIM.positions.slice(0, 6).join(", ")],
      ["Orderings possible", "209! ≈ 10^396"],
    ],
  },
  {
    short: "Swap",
    title: "Write each bit as a synonymous codon",
    visual: "swap",
    body:
      "embedCodeword walks the carriers. For each one the bit picks a codon from that amino acid's pair: the most frequent E. coli codon means 0, the second means 1. If the codon already matches it stays; otherwise it is swapped and recorded as a CodonMutation. The protein is translated before and after, and any difference aborts the stamp.",
    values: [
      ["Codons rewritten", `${CHANGED.size} of ${SIM.codonCount}`],
      ["GC content", `${SIM.gcBefore}% → ${SIM.gcAfter}%`],
      ["Protein identity", "100%"],
    ],
  },
  {
    short: "Look natural",
    title: "Keep the codon statistics looking like the host",
    visual: "natural",
    body:
      "There is no GAN in HelixSign. The live stamp path above is rule-based (the ML service's /ml/embed does the same rank-pair swap). The ML work is a research embedder, DPE: instead of forcing bits onto two codons it samples carrier codons from the host's own codon distribution, with payload bits choosing a balanced group and the key choosing the codon inside it. The dpe_neural variant gets that distribution from NMC, a masked-codon Transformer that predicts each carrier's synonyms from the protein and the untouched codons. Detectors are trained separately to judge the result; nothing is trained adversarially.",
    values: [
      ["Live embedder", "rank-2 swap, k-mer AUC 0.914"],
      ["Best DPE (context)", "k-mer AUC 0.736"],
      ["dpe_neural (NMC)", "k-mer AUC 0.794"],
      ["Where DPE runs", "/ml/embed_dpe, research only"],
    ],
  },
  {
    short: "Stealth check",
    title: "Ask a detector whether it can tell",
    visual: "detect",
    body:
      "runStealthCheck sends the stamped gene, the original and a naive watermark to two trained detectors (a k-mer model and a CNN) and reports each probability of “watermarked”. One sequence can't give an AUC, so the corpus-level numbers on the previous step come from the frozen benchmark. Without the ML service the backend answers with labelled stub scores.",
    values: [],
  },
  {
    short: "Keys",
    title: "With the key vs without it",
    visual: "keys",
    body:
      "Everything that finds or checks the signature is derived from the master key. Type any key below: the browser runs the same HKDF → HMAC-DRBG → shuffle as the backend, reads 64 bits from the codons that key points to, and checks the MAC under that key. The owner's key lands on the true carriers and the MAC checks out. Any other key reads codons that hold nothing, gets noise, and the MAC fails, so it can neither read nor forge an owner.",
    values: [],
  },
];
const STEP_COUNT = STEPS.length;

// ---------------------------------------------------------------- live backend
interface Live {
  state: "idle" | "running" | "done" | "offline";
  mutations?: number;
  gc?: [number, number];
  verifyOwn?: VerifyResult["status"];
  verifyForeign?: VerifyResult["status"];
  stealth?: StealthResult;
  error?: string;
}

function useLive() {
  const [live, setLive] = useState<Live>({ state: "idle" });
  const run = useCallback(async () => {
    setLive({ state: "running" });
    try {
      const stamp = await stampConstruct({
        ownerName: SIM.names.owner,
        projectName: SIM.names.project,
        batchName: SIM.names.batch,
        sequence: GFP.sequence,
        geneName: "sfGFP",
      });
      const d = stamp.data;
      const [own, foreign, stealth] = await Promise.all([
        verifyConstruct(d.stampedSequence),
        verifyConstruct(STAMPED),
        runStealthCheck(d.stampedSequence, GFP.sequence),
      ]);
      setLive({
        state: "done",
        mutations: d.mutations.length,
        gc: [d.stats.gcBefore, d.stats.gcAfter],
        verifyOwn: own.status,
        verifyForeign: foreign.status,
        stealth,
      });
    } catch (e) {
      setLive({ state: "offline", error: e instanceof Error ? e.message : String(e) });
    }
  }, []);
  return { live, run };
}

// ---------------------------------------------------------------- visuals
function CodonGrid({ cell, caption }: { cell: (i: number) => { cls: string; title: string; text?: string }; caption: string }) {
  return (
    <figure className="w-full max-w-[640px]">
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: "repeat(20, minmax(0, 1fr))" }}>
        {Array.from({ length: SIM.codonCount }, (_, i) => {
          const c = cell(i);
          return (
            <div key={i} title={c.title} className={`flex aspect-square items-center justify-center rounded-[3px] font-mono text-[8px] leading-none ${c.cls}`}>
              {c.text}
            </div>
          );
        })}
      </div>
      <figcaption className="mt-3 text-[12px] text-[#6b7280]">{caption}</figcaption>
    </figure>
  );
}

const aaTitle = (i: number) => `codon ${i} · ${GFP.wildtypePeptide[i]} · ${codonAt(GFP.sequence, i)}`;

function ByteRow({ hex, highlight }: { hex: readonly string[]; highlight: (i: number) => string }) {
  return (
    <div className="flex flex-wrap justify-center gap-1.5">
      {hex.map((h, i) => (
        <span key={i} className={`rounded-md border px-2.5 py-2 font-mono text-[15px] font-medium tabular-nums ${highlight(i)}`}>
          {h}
        </span>
      ))}
    </div>
  );
}

function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="mt-3 flex flex-wrap gap-4 text-[12px] text-[#6b7280]">
      {items.map(([cls, label]) => (
        <span key={label} className="inline-flex items-center gap-1.5">
          <span className={`inline-block h-3 w-3 rounded-[3px] ${cls}`} /> {label}
        </span>
      ))}
    </div>
  );
}

function Bars({ rows, max = 1 }: { rows: { label: string; value: number; tone: string; note?: string }[]; max?: number }) {
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[150px_1fr_48px] items-center gap-3 text-[12px]">
          <span className="truncate text-[#525252]" title={r.label}>{r.label}</span>
          <span className="relative h-3 overflow-hidden rounded-full bg-[#f3f4f6]">
            <span className={`absolute inset-y-0 left-0 rounded-full ${r.tone}`} style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className="text-right font-mono tabular-nums text-[#171717]">{r.value.toFixed(3)}</span>
        </div>
      ))}
    </div>
  );
}

function StepVisual({ visual, live, runLive }: { visual: Visual; live: Live; runLive: () => void }) {
  switch (visual) {
    case "bytes":
      return (
        <div className="space-y-5 text-center">
          <ByteRow hex={SIM.payloadHex} highlight={(i) => (i >= 6 ? "border-[#f97316] bg-[#fff7ed] text-[#c2410c]" : "border-[#e5e7eb] bg-white")} />
          <div className="flex justify-center gap-6 text-[12px] text-[#6b7280]">
            <span>owner · project · batch</span>
            <span className="text-[#c2410c]">MAC (needs the key)</span>
          </div>
        </div>
      );
    case "bits":
      return (
        <div className="w-full max-w-[640px] space-y-5">
          <ByteRow hex={SIM.codewordHex} highlight={(i) => (i >= 8 ? "border-[#171717] bg-[#171717] text-white" : "border-[#e5e7eb] bg-white")} />
          <div className="grid gap-[3px]" style={{ gridTemplateColumns: "repeat(32, minmax(0, 1fr))" }} aria-label="128 codeword bits">
            {[...SIM.bits].map((b, i) => (
              <span key={i} className={`aspect-square rounded-[2px] ${b === "1" ? "bg-[#f97316]" : "bg-[#d4d4d4]"}`} />
            ))}
          </div>
          <Legend items={[["bg-[#f97316]", "1"], ["bg-[#d4d4d4]", "0"], ["bg-[#171717]", "parity bytes"]]} />
        </div>
      );
    case "eligible":
      return (
        <div>
          <CodonGrid
            caption="sfGFP, 239 codons. Dark cells can carry a bit."
            cell={(i) => ({ cls: SIM.eligibility[i] === "1" ? "bg-[#404040] text-white" : "bg-[#f3f4f6] text-[#9ca3af]", title: aaTitle(i), text: GFP.wildtypePeptide[i] })}
          />
        </div>
      );
    case "order":
      return (
        <CodonGrid
          caption="Number = which codeword bit lands here (first 128 shown). Order comes from the key, not the sequence."
          cell={(i) => {
            const b = BIT_INDEX.get(i);
            if (b === undefined) return { cls: "bg-[#f3f4f6]", title: aaTitle(i) };
            const first = b < 128;
            return { cls: first ? (SIM.bits[b] === "1" ? "bg-[#f97316] text-white" : "bg-[#525252] text-white") : "bg-[#e5e7eb] text-[#6b7280]", title: `${aaTitle(i)} · bit ${b}`, text: first ? String(b) : "" };
          }}
        />
      );
    case "swap":
      return (
        <div>
          <CodonGrid
            caption="Orange = codon swapped for a synonym. Grey = carrier that already held the right codon."
            cell={(i) => {
              const before = codonAt(GFP.sequence, i);
              const after = codonAt(STAMPED, i);
              if (CHANGED.has(i)) return { cls: "bg-[#f97316] text-white", title: `${aaTitle(i)} → ${after}`, text: GFP.wildtypePeptide[i] };
              if (BIT_INDEX.has(i)) return { cls: "bg-[#a3a3a3] text-white", title: `${aaTitle(i)} kept`, text: GFP.wildtypePeptide[i] };
              return { cls: "bg-[#f3f4f6] text-[#c4c4c4]", title: `${aaTitle(i)} (${before})`, text: GFP.wildtypePeptide[i] };
            }}
          />
          <p className="mt-4 font-mono text-[12px] text-[#525252]">
            protein before = after: <span className="text-[#15803d]">{GFP.wildtypePeptide.slice(0, 24)}…</span>
          </p>
        </div>
      );
    case "natural":
      return (
        <div className="w-full max-w-[600px] space-y-6">
          <div>
            <p className="mb-3 text-[13px] font-medium">Informed-warden AUC, k-mer detector (0.5 = can't tell)</p>
            <Bars rows={WARDEN.map((w) => ({ label: w.label, value: w.kmer, tone: w.scheme === "helixsign" ? "bg-[#171717]" : w.scheme === "dpe_neural" ? "bg-[#f97316]" : "bg-[#a3a3a3]" }))} />
          </div>
          <div>
            <p className="mb-3 text-[13px] font-medium">Same, CNN detector</p>
            <Bars rows={WARDEN.map((w) => ({ label: w.label, value: w.cnn, tone: w.scheme === "helixsign" ? "bg-[#171717]" : w.scheme === "dpe_neural" ? "bg-[#f97316]" : "bg-[#a3a3a3]" }))} />
          </div>
          <p className="text-[12px] leading-[1.6] text-[#6b7280]">
            Source: ml/artifacts/informed_warden_v2.json, 3 seeds, 2,400 train / 568 test E. coli genes, DPE slack 6 bits. The warden knows the
            algorithm and trains on stamped genes made with a different key. Lower is stealthier; none reach 0.5.
          </p>
        </div>
      );
    case "detect": {
      const s = live.stealth;
      return (
        <div className="w-full max-w-[560px] space-y-5">
          {s ? (
            <>
              <Bars
                rows={[
                  ...(s.wildtype ? [{ label: "Original sfGFP · k-mer", value: s.wildtype.kmerDetectorProb, tone: "bg-[#a3a3a3]" }, { label: "Original sfGFP · CNN", value: s.wildtype.cnnDetectorProb, tone: "bg-[#a3a3a3]" }] : []),
                  { label: "HelixSign stamp · k-mer", value: s.kmerProbability, tone: "bg-[#f97316]" },
                  { label: "HelixSign stamp · CNN", value: s.cnnProbability, tone: "bg-[#f97316]" },
                  ...(s.naiveTag ? [{ label: "Naive tag · k-mer", value: s.naiveTag.kmerDetectorProb, tone: "bg-[#171717]" }, { label: "Naive tag · CNN", value: s.naiveTag.cnnDetectorProb, tone: "bg-[#171717]" }] : []),
                ]}
              />
              <p className={`text-[12px] ${s.scoreSource === "ml-service" ? "text-[#15803d]" : "text-[#b45309]"}`}>
                {s.scoreSource === "ml-service" ? "Measured by the ML service's trained detectors." : "Synthetic stub scores: the ML service is not attached, so these are placeholders, not measurements."}
              </p>
            </>
          ) : (
            <LivePrompt live={live} runLive={runLive} what="probabilities from /api/stealth" />
          )}
        </div>
      );
    }
    case "keys":
      return <KeyComparison live={live} runLive={runLive} />;
  }
}

function LivePrompt({ live, runLive, what }: { live: Live; runLive: () => void; what: string }) {
  return (
    <div className="rounded-xl border border-dashed border-[#d4d4d4] p-6 text-center">
      {live.state === "offline" ? (
        <p className="text-[13px] text-[#b45309]">Backend unreachable ({live.error}). Start it on :3001 to see live values.</p>
      ) : (
        <p className="text-[13px] text-[#6b7280]">Stamp sfGFP on the live backend to see {what}.</p>
      )}
      <button type="button" onClick={runLive} disabled={live.state === "running"} className="sim-text-btn sim-text-btn-primary mt-4 inline-flex items-center gap-2">
        {live.state === "running" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
        {live.state === "offline" ? "Retry" : "Run live"}
      </button>
      <p className="mt-3 text-[11px] text-[#9ca3af]">Calls /api/stamp (adds a registry record), /api/verify and /api/stealth.</p>
    </div>
  );
}

function KeyComparison({ live, runLive }: { live: Live; runLive: () => void }) {
  const [attackerKey, setAttackerKey] = useState("my-best-guess");
  const [own, setOwn] = useState<DecodeAttempt | null>(null);
  const [other, setOther] = useState<DecodeAttempt | null>(null);

  useEffect(() => {
    attemptDecode(DEMO_KEY, STAMPED, ELIGIBLE, SIM.positions).then(setOwn);
  }, []);
  useEffect(() => {
    let stale = false;
    attemptDecode(attackerKey, STAMPED, ELIGIBLE, SIM.positions).then((r) => !stale && setOther(r));
    return () => {
      stale = true;
    };
  }, [attackerKey]);

  const firstCarriers = (r: DecodeAttempt | null) => new Set(r?.positions.slice(0, 64) ?? []);
  const ownSet = firstCarriers(own);
  const otherSet = firstCarriers(other);

  const Column = ({ title, r, set, keyField }: { title: string; r: DecodeAttempt | null; set: Set<number>; keyField: React.ReactNode }) => (
    <div className="min-w-0 flex-1 rounded-xl border border-[#ececec] p-4">
      <p className="mb-2 text-[13px] font-semibold">{title}</p>
      {keyField}
      <div className="mt-3 grid gap-[2px]" style={{ gridTemplateColumns: "repeat(20, minmax(0, 1fr))" }}>
        {Array.from({ length: SIM.codonCount }, (_, i) => {
          const hit = set.has(i);
          const truth = BIT_INDEX.has(i) && (BIT_INDEX.get(i)! < 64);
          return <span key={i} title={aaTitle(i)} className={`aspect-square rounded-[2px] ${hit ? (truth && r?.macValid ? "bg-[#f97316]" : "bg-[#525252]") : "bg-[#f3f4f6]"}`} />;
        })}
      </div>
      {r && (
        <dl className="mt-3 space-y-1 text-[12px]">
          <div className="flex justify-between gap-2"><dt className="text-[#6b7280]">Reads codes</dt><dd className="font-mono">{r.codes.map(hex16).join(" ")}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-[#6b7280]">On true carriers</dt><dd className="font-mono">{r.aligned} / 64</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-[#6b7280]">MAC read / expected</dt><dd className="font-mono">{hex16(r.mac)} / {hex16(r.expectedMac)}</dd></div>
          <div className={`mt-2 rounded-md px-2 py-1.5 text-center font-medium ${r.macValid ? "bg-[#f0fdf4] text-[#15803d]" : "bg-[#fef2f2] text-[#b91c1c]"}`}>
            {r.macValid ? `Verified: ${SIM.names.owner}` : "MAC fails: not verified"}
          </div>
        </dl>
      )}
    </div>
  );

  return (
    <div className="w-full max-w-[760px] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <Column
          title="Owner (holds the key)"
          r={own}
          set={ownSet}
          keyField={<p className="truncate rounded-md bg-[#fafafa] px-2 py-1.5 font-mono text-[11px] text-[#6b7280]" title="backend/tests/setup.ts test key">key 1111…1111 (demo test key)</p>}
        />
        <Column
          title="Outsider (guesses a key)"
          r={other}
          set={otherSet}
          keyField={
            <label className="flex items-center gap-2 rounded-md border border-[#e5e5e5] px-2 py-1 focus-within:border-[#f97316]">
              <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#9ca3af]" aria-hidden="true" />
              <span className="sr-only">Attacker key</span>
              <input value={attackerKey} onChange={(e) => setAttackerKey(e.target.value)} className="w-full bg-transparent font-mono text-[11px] outline-none" spellCheck={false} />
            </label>
          }
        />
      </div>
      <p className="text-[12px] leading-[1.6] text-[#6b7280]">
        Cells = the 64 codons each key would read the payload from. Computed in this browser with WebCrypto, mirroring crypto.ts and carrier.ts; skips tile
        voting and Reed–Solomon, which the untouched gene doesn&apos;t need. Even an outsider who somehow found the positions could read the codes (they
        are signed, not encrypted) but could not produce a MAC for a different owner without the key.
      </p>
      <div className="rounded-xl border border-[#ececec] p-4">
        <p className="mb-2 text-[13px] font-semibold">Live backend: /api/verify</p>
        {live.state === "done" ? (
          <dl className="space-y-1 text-[12px]">
            <div className="flex justify-between gap-2"><dt className="text-[#6b7280]">sfGFP stamped by this server just now</dt><dd className="font-mono">{live.verifyOwn}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-[#6b7280]">sfGFP stamped under the demo key</dt><dd className="font-mono">{live.verifyForeign}</dd></div>
            <p className="pt-1 text-[11px] text-[#9ca3af]">
              The server only knows its own MASTER_KEY. A stamp made under another key decodes to a failing MAC and comes back not_found (unless the server
              happens to run with the test key).
            </p>
          </dl>
        ) : (
          <LivePrompt live={live} runLive={runLive} what="how the server's key treats both stamps" />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- shell (same controls as HelixSimulation)
export function StegoSimulation() {
  const [step, setStep] = useState(0);
  const stepRef = useRef(step);
  const { live, run } = useLive();

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  const go = useCallback((next: number) => setStep(Math.max(0, Math.min(STEP_COUNT - 1, next))), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowRight") go(stepRef.current + 1);
      if (e.key === "ArrowLeft") go(stepRef.current - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const current = STEPS[step];
  const atEnd = step >= STEP_COUNT - 1;
  const values: [string, string][] =
    current.visual === "swap" && live.state === "done"
      ? [...current.values, ["Live stamp (server key)", `${live.mutations} rewritten, GC ${live.gc?.[0]}% → ${live.gc?.[1]}%`]]
      : current.values;

  return (
    <div className="sim-root flex flex-col overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white text-left text-[#171717] dark:border-[#262626]">
      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section className="flex min-w-0 flex-col lg:flex-1" aria-label="Step visual">
          <div className="px-4 pt-4 sm:px-6 sm:pt-5">
            <h1 className="text-[15px] font-semibold tracking-[-0.01em]">How the signature hides in DNA</h1>
            <p className="mt-0.5 text-[13px] text-[#6b7280]">sfGFP, stamped by the real HelixSign core; key comparison runs in your browser</p>
          </div>
          <div key={step} className="sim-enter flex min-h-[420px] flex-1 items-center justify-center px-4 py-8 sm:px-8">
            <StepVisual visual={current.visual} live={live} runLive={run} />
          </div>

          <div className="shrink-0 border-t border-[#ececec] bg-white px-3 py-3 sm:px-5">
            <div className="flex items-center gap-2 sm:gap-3">
              <button type="button" onClick={() => go(step - 1)} disabled={step === 0} aria-label="Previous step" className="sim-btn">
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => go(step + 1)} disabled={atEnd} aria-label="Next step" className="sim-btn sim-btn-primary">
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <ol className="ml-1 flex min-w-0 flex-1 gap-1" aria-label="Steps">
                {STEPS.map((s, i) => (
                  <li key={s.short} className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => go(i)}
                      aria-current={i === step ? "step" : undefined}
                      aria-label={`Step ${i + 1}: ${s.title}`}
                      className="group flex w-full flex-col gap-1.5 rounded-md px-1 py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f97316]"
                    >
                      <span className={`block h-[3px] w-full rounded-full ${i <= step ? "bg-[#f97316]" : "bg-[#ececec]"}`} />
                      <span className={`hidden truncate text-[12px] font-medium tabular-nums xl:block ${i === step ? "text-[#171717]" : "text-[#9ca3af] group-hover:text-[#525252]"}`}>
                        {i + 1}. {s.short}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <aside className="shrink-0 border-t border-[#ececec] lg:w-[400px] lg:border-l lg:border-t-0">
          <div className="px-5 py-6 sm:px-7 lg:py-8" aria-live="polite">
            <p className="text-[13px] font-medium tabular-nums text-[#9ca3af]">Step {step + 1} of {STEP_COUNT}</p>
            <h2 key={step} className="sim-enter mt-2 text-[24px] font-semibold leading-[1.15] tracking-[-0.025em] text-balance">{current.title}</h2>
            <p key={`b${step}`} className="sim-enter mt-3 max-w-[60ch] text-[15px] leading-[1.65] text-[#525252]">{current.body}</p>
            {values.length > 0 && (
              <dl key={`v${step}`} className="sim-enter mt-6 border-t border-[#ececec]">
                {values.map(([k, v]) => (
                  <div key={k} className="flex items-baseline justify-between gap-4 border-b border-[#ececec] py-2.5">
                    <dt className="text-[13px] text-[#6b7280]">{k}</dt>
                    <dd className="text-right font-mono text-[13px] font-medium tabular-nums text-[#171717] break-all">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="mt-6 flex items-center gap-3">
              <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className="sim-text-btn">Back</button>
              <button type="button" onClick={() => go(step + 1)} disabled={atEnd} className="sim-text-btn sim-text-btn-primary">
                {atEnd ? "Done" : `Next: ${STEPS[step + 1].short}`}
              </button>
            </div>
            <p className="mt-8 text-[12px] leading-[1.6] text-[#9ca3af]">
              Static values come from the backend core run on sfGFP with the public test key from backend/tests/setup.ts. A production MASTER_KEY gives
              different codes, MAC and carrier order; the steps are the same. Arrow keys move between steps.
            </p>
          </div>
        </aside>
      </main>

      <style>{`
        .sim-btn { display: inline-flex; align-items: center; justify-content: center; height: 36px; width: 36px; flex-shrink: 0; border-radius: 9999px;
          border: 1px solid #e5e5e5; background: #fff; color: #171717; transition: background-color 150ms, border-color 150ms, transform 120ms; }
        .sim-btn:hover:not(:disabled) { background: #fafafa; border-color: #d4d4d4; }
        .sim-btn:active:not(:disabled) { transform: scale(0.95); }
        .sim-btn:disabled { color: #d4d4d4; cursor: not-allowed; }
        .sim-btn:focus-visible, .sim-text-btn:focus-visible { outline: 2px solid #f97316; outline-offset: 2px; }
        .sim-btn-primary { background: #171717; border-color: #171717; color: #fff; }
        .sim-btn-primary:hover:not(:disabled) { background: #262626; border-color: #262626; }
        .sim-btn-primary:disabled { background: #e5e5e5; border-color: #e5e5e5; color: #fff; }
        .sim-text-btn { height: 36px; padding: 0 14px; border-radius: 9999px; font-size: 14px; font-weight: 500; border: 1px solid #e5e5e5; color: #171717;
          background: #fff; transition: background-color 150ms, transform 120ms; }
        .sim-text-btn:hover:not(:disabled) { background: #fafafa; }
        .sim-text-btn:active:not(:disabled) { transform: scale(0.97); }
        .sim-text-btn:disabled { color: #c4c4c4; cursor: not-allowed; }
        .sim-text-btn-primary { background: #f97316; border-color: #f97316; color: #fff; }
        .sim-text-btn-primary:hover:not(:disabled) { background: #ea6a0c; }
        .sim-text-btn-primary:disabled { background: #fde3cf; border-color: #fde3cf; color: #fff; }
        .sim-enter { animation: sim-enter 420ms cubic-bezier(0.16, 1, 0.3, 1) both; }
        @keyframes sim-enter { from { opacity: 0; transform: translateY(6px); filter: blur(2px); } }
        @media (prefers-reduced-motion: reduce) { .sim-enter { animation: none; } .sim-btn, .sim-text-btn { transition: none; } }
      `}</style>
    </div>
  );
}
