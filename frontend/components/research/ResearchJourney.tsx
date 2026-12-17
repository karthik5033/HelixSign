"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Columns2, List } from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";
import { Button } from "@/components/ui/button";
import {
  ArmBars,
  AttackDecay,
  FrontierPlot,
  RateCurves,
  TraceChart,
  WardenBars,
} from "@/components/research/JourneyCharts";
import {
  ATTACK_SERIES,
  ERASURE_AT,
  FITNESS,
  FRONTIER,
  INDEL_CURVES,
  NMC_SURPRISAL_AUC,
  STANDING,
  SUBSTITUTION_CURVE,
  THREE_ARM,
  TRACE,
  WARDEN,
} from "@/lib/researchJourney";

/* ------------------------------------------------------------- primitives */

function Source({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-[11px] font-mono leading-relaxed text-[#6b7280]">{children}</p>;
}

function Plate({
  title,
  children,
  source,
}: {
  title: string;
  children: React.ReactNode;
  source: string;
}) {
  return (
    <figure className="mt-4 border border-[#e5e7eb] rounded-xl bg-[#ffffff]">
      <figcaption className="px-4 py-2.5 border-b border-[#e5e7eb] text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">
        {title}
      </figcaption>
      <div className="px-4 py-3 [&_svg]:max-h-[280px] [&_svg]:w-full">{children}</div>
      <div className="px-4 pb-3 text-[11px] font-mono leading-relaxed text-[#6b7280]">{source}</div>
    </figure>
  );
}

function Figures({ items }: { items: { value: string; label: string; strong?: boolean }[] }) {
  return (
    <dl className="mt-8 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-6 border-t border-[#e5e7eb] pt-6">
      {items.map((it) => (
        <div key={it.label}>
          <dt className="sr-only">{it.label}</dt>
          <dd
            className={`font-mono tabular-nums text-[26px] leading-none tracking-[-0.02em] ${
              it.strong ? "text-[#f97316]" : "text-[#171717]"
            }`}
          >
            {it.value}
          </dd>
          <p className="mt-2 text-[12.5px] leading-snug text-[#6b7280]">{it.label}</p>
        </div>
      ))}
    </dl>
  );
}

function Note({
  kind,
  title,
  children,
}: {
  kind: "new" | "limit";
  title: string;
  children: React.ReactNode;
}) {
  const isNew = kind === "new";
  return (
    <div
      className={`mt-8 rounded-xl border p-5 ${
        isNew ? "border-[#f97316] bg-[#fff7ed]" : "border-[#e5e7eb] bg-[#fafafa]"
      }`}
    >
      <p
        className={`text-[11px] font-mono uppercase tracking-[0.08em] ${
          isNew ? "text-[#c2410c]" : "text-[#6b7280]"
        }`}
      >
        {isNew ? "New in this phase" : "What this does not show"}
      </p>
      <p className="mt-2 text-[15px] font-medium text-[#171717]">{title}</p>
      <p className="mt-2 text-[14.5px] leading-[1.65] text-[#4b5563]">{children}</p>
    </div>
  );
}

function Phase({
  id,
  index,
  status,
  title,
  lede,
  visual,
  bottom,
  horizontal = false,
  children,
}: {
  id: string;
  index: string;
  status: string;
  title: string;
  lede: string;
  visual?: React.ReactNode;
  bottom?: React.ReactNode;
  horizontal?: boolean;
  children: React.ReactNode;
}) {
  const broke = status === "broke" || status === "withdrawn";
  if (horizontal) {
    return (
      <section id={id} className="scroll-mt-20 border-t border-[#e5e7eb]">
        <div className="mx-auto max-w-6xl px-6 py-8">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="font-mono tabular-nums text-[32px] leading-none tracking-[-0.03em] text-[#171717]">
              {index}
            </span>
            <span
              className={`text-[11px] font-mono uppercase tracking-[0.08em] px-2 py-0.5 rounded border ${
                broke
                  ? "text-[#6b7280] border-[#e5e7eb] bg-[#fafafa]"
                  : "text-[#c2410c] border-[#fed7aa] bg-[#fff7ed]"
              }`}
            >
              {status}
            </span>
            <h2 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.025em] leading-[1.2] text-[#171717] text-balance">
              {title}
            </h2>
          </div>
          <div className={`grid grid-cols-1 ${visual ? "lg:grid-cols-12 gap-8 items-start" : ""}`}>
            <div className={visual ? "lg:col-span-6 min-w-0" : "max-w-[74ch]"}>
              <p className="text-[15px] leading-[1.65] text-[#4b5563]">{lede}</p>
              {children}
            </div>
            {visual && <div className="lg:col-span-6 min-w-0">{visual}</div>}
          </div>
          {bottom && <div className="mt-6">{bottom}</div>}
        </div>
      </section>
    );
  }
  return (
    <section id={id} className="scroll-mt-20 border-t border-[#e5e7eb]">
      <div className="mx-auto max-w-6xl px-6 grid grid-cols-1 lg:grid-cols-12 gap-x-10">
        <div className="relative lg:col-span-3 pt-14 pb-2 lg:pb-14">
          <span
            aria-hidden="true"
            className={`absolute left-0 top-0 bottom-0 hidden lg:block w-px ${
              broke ? "bg-[#d4d4d8]" : "bg-[#f97316]"
            }`}
          />
          <span
            aria-hidden="true"
            className={`absolute left-[-3px] top-[66px] hidden lg:block h-[7px] w-[7px] rounded-full ${
              broke ? "bg-[#d4d4d8]" : "bg-[#f97316]"
            }`}
          />
          <div className="lg:sticky lg:top-24 lg:pl-7">
            <div className="flex items-baseline gap-3">
              <span className="font-mono tabular-nums text-[40px] leading-none tracking-[-0.03em] text-[#171717]">
                {index}
              </span>
              <span
                className={`text-[11px] font-mono uppercase tracking-[0.08em] ${
                  broke ? "text-[#6b7280]" : "text-[#c2410c]"
                }`}
              >
                {status}
              </span>
            </div>
          </div>
        </div>
        <div className="lg:col-span-9 pt-2 lg:pt-14 pb-16">
          <h2 className="text-[26px] sm:text-[32px] font-semibold tracking-[-0.025em] leading-[1.15] text-[#171717] text-balance">
            {title}
          </h2>
          <p className="mt-4 max-w-[68ch] text-[16px] leading-[1.7] text-[#4b5563]">{lede}</p>
          {visual}
          {children}
          {bottom}
        </div>
      </div>
    </section>
  );
}

const PHASE_LINKS: [string, string, string][] = [
  ["00", "Substitutions", "phase-00"],
  ["01", "Indels", "phase-01"],
  ["02", "Content anchors", "phase-02"],
  ["03", "The audit", "phase-03"],
  ["04", "Blind re-run", "phase-04"],
  ["05", "The warden", "phase-05"],
  ["06", "Attacks", "phase-06"],
  ["07", "Standing", "phase-07"],
];

/* ------------------------------------------------------------------- page */

export default function ResearchJourney() {
  const [activePhase, setActivePhase] = useState<string>("00");
  const [viewMode, setViewMode] = useState<"timeline" | "all">("timeline");

  useEffect(() => {
    const syncHash = () => {
      const hash = window.location.hash.replace("#phase-", "");
      if (PHASE_LINKS.some(([n]) => n === hash)) {
        setActivePhase(hash);
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const selectPhase = (phase: string) => {
    setActivePhase(phase);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `#phase-${phase}`);
    }
  };

  const activeIdx = Math.max(0, PHASE_LINKS.findIndex(([n]) => n === activePhase));
  const stepPhase = (delta: number) => {
    const next = Math.min(PHASE_LINKS.length - 1, Math.max(0, activeIdx + delta));
    selectPhase(PHASE_LINKS[next][0]);
  };
  const showPhase = (n: string) => viewMode === "all" || activePhase === n;
  const isHoriz = viewMode === "timeline";

  return (
    <div className="min-h-screen bg-[#ffffff] text-[#171717] flex flex-col font-sans">
      <header className="sticky top-0 z-30 w-full border-b border-[#e5e7eb] bg-[#ffffff]">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <AppLogo size="md" />
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/benchmark"
              className="text-xs font-medium text-[#6b7280] hover:text-[#171717] transition-colors"
            >
              Benchmark
            </Link>
            <Link
              href="/architecture"
              className="hidden sm:block text-xs font-medium text-[#6b7280] hover:text-[#171717] transition-colors"
            >
              Architecture
            </Link>
            <Link
              href="/docs"
              className="hidden sm:block text-xs font-medium text-[#6b7280] hover:text-[#171717] transition-colors"
            >
              Docs
            </Link>
            <Link href="/stamp">
              <Button size="sm" className="h-8 text-xs">
                Open Workspace
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* ---------------------------------------------- first viewport */}
        <section className="mx-auto max-w-6xl px-6 pt-8 sm:pt-10 pb-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <h1 className="max-w-[22ch] text-[30px] sm:text-[40px] lg:text-[46px] font-semibold tracking-[-0.03em] leading-[1.06] text-[#171717]">
                We spent eight phases trying to{" "}
                <span className="text-[#f97316]">break our own watermark</span>.
              </h1>
              <p className="mt-3 max-w-[70ch] text-[15px] leading-[1.6] text-[#4b5563]">
                Substitutions were never the hard part. Step through the horizontal timeline below to
                inspect what broke the watermark, what fixed it, the audit that withdrew a headline
                number, and what an attacker can still do.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode("timeline")}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === "timeline"
                    ? "border-[#f97316] bg-[#fff7ed] text-[#c2410c]"
                    : "border-[#e5e7eb] bg-white text-[#6b7280] hover:text-[#171717]"
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                Horizontal Timeline
              </button>
              <button
                type="button"
                onClick={() => setViewMode("all")}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === "all"
                    ? "border-[#171717] bg-[#171717] text-white"
                    : "border-[#e5e7eb] bg-white text-[#6b7280] hover:text-[#171717]"
                }`}
              >
                <List className="w-3.5 h-3.5" />
                All Phases
              </button>
            </div>
          </div>

          <div className="journey-plot mt-6">
            <div className="hidden sm:block">
              <TraceChart nodes={TRACE} activePhase={isHoriz ? activePhase : undefined} onSelectPhase={isHoriz ? selectPhase : undefined} />
            </div>

            <ol className="sm:hidden border-t border-[#e5e7eb]">
              {TRACE.map((n) => (
                <li key={n.phase} className="border-b border-[#e5e7eb]">
                  <a href={`#${n.anchor}`} className="flex gap-3 py-3.5">
                    <span className="font-mono tabular-nums text-[13px] leading-6 text-[#6b7280]">
                      {n.phase}
                    </span>
                    <span className="flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="text-[15px] font-medium text-[#171717]">{n.short}</span>
                        {n.value !== null && (
                          <span className="flex items-center gap-2 shrink-0">
                            <span
                              aria-hidden="true"
                              className={`inline-block w-2 h-2 rounded-full ${
                                n.decoder === "key-only"
                                  ? "bg-[#f97316]"
                                  : "border border-[#9ca3af] bg-white"
                              }`}
                            />
                            <span className="font-mono tabular-nums text-[14px] text-[#171717]">
                              {n.value.toFixed(1)}%
                            </span>
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block text-[13px] leading-snug text-[#6b7280]">
                        {n.caption}
                      </span>
                    </span>
                  </a>
                </li>
              ))}
            </ol>
            <p className="sm:hidden mt-3 text-[11px] font-mono text-[#6b7280]">
              CARRIER-BIT RECOVERY @ 0.5% COMBINED INDEL
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] font-mono text-[#6b7280]">
              <span className="flex items-center gap-2">
                <span aria-hidden="true" className="inline-block w-2.5 h-2.5 rounded-full bg-[#f97316]" />
                KEY-ONLY DECODER — A REAL VERIFICATION RESULT
              </span>
              <span className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="inline-block w-2.5 h-2.5 rounded-full border border-[#9ca3af] bg-white"
                />
                REFERENCE-ASSISTED — AN ORACLE UPPER BOUND
              </span>
            </div>

            {isHoriz && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => stepPhase(-1)}
                  disabled={activeIdx === 0}
                  aria-label="Previous phase"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#e5e7eb] px-2.5 py-1 text-xs font-medium text-[#171717] hover:bg-[#fafafa] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <span className="font-mono text-xs text-[#6b7280] px-1">
                  {activePhase} / 07
                </span>
                <button
                  type="button"
                  onClick={() => stepPhase(1)}
                  disabled={activeIdx === PHASE_LINKS.length - 1}
                  aria-label="Next phase"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#e5e7eb] px-2.5 py-1 text-xs font-medium text-[#171717] hover:bg-[#fafafa] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Horizontal timeline stepper rail */}
          <nav aria-label="Horizontal Phase Timeline" className="mt-5 overflow-x-auto pb-2">
            <ol className="relative flex items-center min-w-[680px] gap-1.5">
              {PHASE_LINKS.map(([n, label, anchor], i) => {
                const isActive = isHoriz && activePhase === n;
                const isPast = isHoriz && i < activeIdx;
                return (
                  <li key={n} className="flex-1 flex items-center">
                    <a
                      href={`#${anchor}`}
                      onClick={(e) => {
                        if (isHoriz) {
                          e.preventDefault();
                          selectPhase(n);
                        }
                      }}
                      className={`w-full flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[12px] transition-colors ${
                        isActive
                          ? "border-[#f97316] bg-[#fff7ed] text-[#171717] font-medium shadow-xs"
                          : isPast
                          ? "border-[#fed7aa] bg-white text-[#4b5563] hover:border-[#f97316]"
                          : "border-[#e5e7eb] bg-white text-[#6b7280] hover:border-[#171717] hover:text-[#171717]"
                      }`}
                    >
                      <span
                        className={`font-mono tabular-nums text-[11px] ${
                          isActive ? "text-[#c2410c] font-semibold" : "text-[#6b7280]"
                        }`}
                      >
                        {n}
                      </span>
                      <span className="truncate">{label}</span>
                    </a>
                  </li>
                );
              })}
            </ol>
          </nav>

        </section>

        {/* ------------------------------------------------------ phase 00 */}
        {showPhase("00") && (
        <Phase
          id="phase-00"
          index="00"
          status="held"
          horizontal={isHoriz}
          title="A signature that leaves the protein untouched"
          lede="HelixSign writes a 64-bit provenance payload — owner, project, batch, and a MAC — into the third base of synonymous codons. Which codons carry is decided by an HKDF-derived key, the payload is wrapped in Reed–Solomon RS(16,8) over GF(256), and the translated protein is identical to the original. Against the error mode everyone tests first, point substitutions, it holds comfortably: every carrier bit survives at 0.1%, and nine in ten survive a punishing 5% — before any error correction is applied."
          visual={
          <Plate
            title="Carrier-bit recovery under substitutions, 0.1% to 5%"
            source="5 E. coli K-12 genes × 30 trials per rate. Raw carrier-bit recovery with no error correction applied; erasure rate 0% throughout. Source: ml/artifacts/noise_benchmark.json"
          >
            <RateCurves
              series={[SUBSTITUTION_CURVE]}
              ticks={[0.1, 0.5, 1, 2, 3, 5]}
              legend={false}
              label="Carrier-bit recovery under substitutions: 100 percent at 0.1 percent, 99.45 at 0.5, 97.67 at 1, 96.88 at 2, 95.0 at 3 and 92.86 at 5 percent."
            />
          </Plate>
          }
        >

          <Figures
            items={[
              { value: "100.0%", label: "Carrier bits recovered at 0.1% substitution" },
              { value: "92.9%", label: "Still recovered at a 5% substitution rate" },
              { value: "100%", label: "Protein identity — every stamped gene translates unchanged" },
            ]}
          />
        </Phase>
        )}

        {/* ------------------------------------------------------ phase 01 */}
        {showPhase("01") && (
        <Phase
          id="phase-01"
          index="01"
          status="broke"
          horizontal={isHoriz}
          title="One missing base undoes all of it"
          lede="Carriers were addressed by position: the n-th eligible codon, counted from the start. An insertion or deletion moves every downstream codon boundary, so the decoder reads across frames and the carriers it finds are not the carriers that were written. An indel rate of 0.1% already leaves 72% of carriers unreadable. Reed–Solomon cannot rescue this — it corrects a few corrupted bytes, not a shift that corrupts everything after it."
          visual={
          <div className="space-y-5">
            <Plate
              title="Carrier-bit recovery under insertions, deletions, and both"
              source="5 genes × 30 trials per rate, raw recovery without ECC. Source: ml/artifacts/noise_benchmark.json"
            >
              <RateCurves
                series={INDEL_CURVES}
                ticks={[0.1, 0.5, 1, 2]}
                label="Recovery collapses under indels: insertions fall from 28 percent at 0.1 percent to 0.67 at 0.5 percent and zero beyond; deletions follow the same path; combined indels fall from 45 percent to 16.8 and then 5.8 percent."
              />
            </Plate>
            <div className="overflow-x-auto rounded-xl border border-[#e5e7eb] bg-white px-4 py-3">
              <table className="w-full text-left border-collapse">
                <caption className="sr-only">
                  Share of carriers unreadable by combined indel rate
                </caption>
                <thead>
                  <tr className="border-b border-[#e5e7eb]">
                    <th className="py-1.5 pr-4 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280] font-medium">
                      Combined indel rate
                    </th>
                    <th className="py-1.5 text-right text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280] font-medium">
                      Carriers unreadable
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ERASURE_AT.map((r) => (
                    <tr key={r.rate} className="border-b border-[#f3f4f6] last:border-b-0">
                      <td className="py-2 pr-4 font-mono tabular-nums text-[13px] text-[#171717]">
                        {r.rate}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-[13px] text-[#171717]">
                        {r.erased.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          }
        >

          <Figures
            items={[
              { value: "28.0%", label: "Bits recovered at a 0.1% insertion rate" },
              { value: "16.8%", label: "Bits recovered at 0.5% combined indels" },
              { value: "92.0%", label: "Carriers unreadable at a 2% indel rate" },
            ]}
          />

          <Note kind="limit" title="The question this forced">
            A carrier has to be findable without counting from the start of the gene. Nothing in
            the scheme could do that, so the addressing had to change.
          </Note>
        </Phase>
        )}

        {/* ------------------------------------------------------ phase 02 */}
        {showPhase("02") && (
        <Phase
          id="phase-02"
          index="02"
          status="novel"
          horizontal={isHoriz}
          title="Carriers addressed by content, not by position"
          lede="Stop numbering the codons. Each eligible codon is hashed with the secret key together with the five amino acids surrounding it, and the hash decides whether that codon carries a bit. A deletion disturbs only the few windows that overlap it and leaves every other carrier exactly where it was, because a carrier's identity is now a property of the local protein sequence rather than of an index. On top sits a HEDGES-style convolutional keystream and a beam-search decoder that tracks residual frame drift, with an erasure-aware RS(16,8) behind it. The first measurement looked decisive: 94.1% of bits at a 0.5% indel rate, against 16.8% before."
          visual={
          <Plate
            title="Carrier-bit recovery by decoder, across indel rates"
            source="5 held-out genes × 30 trials × 4 rates = 600 trials per arm. Bit recovery before error correction. The reference-assisted arm is an oracle upper bound, not a verification result. Source: ml/artifacts/c1_blind_benchmark.json"
          >
            <ArmBars
              rows={THREE_ARM}
              metric="bit"
              label="Carrier-bit recovery by arm. At 0.5 percent indel the index-permutation baseline reaches 51.5 percent, which is chance; the blind content-anchored decoder reaches 89.5; the reference-assisted oracle 94.1."
            />
          </Plate>
          }
        >

          <Note kind="new" title="Content-anchored carrier addressing">
            Carrier identity is a keyed function of the local amino-acid window (HMAC-SHA256 over
            five residues), so it is invariant to a shifted index. An indel costs the carriers it
            touches; it no longer costs every carrier downstream of it.
          </Note>
        </Phase>
        )}

        {/* ------------------------------------------------------ phase 03 */}
        {showPhase("03") && (
        <Phase
          id="phase-03"
          index="03"
          status="withdrawn"
          horizontal={isHoriz}
          title="The audit that withdrew our own headline"
          lede="Before that number went anywhere, a read-only audit asked a narrow question: what was the decoder actually handed? It was being called with the amino-acid sequence of the unmutated gene — which gives away the reading frame outright — and with the encoder's own list of carrier positions. A verifier in the field holds a key and a sequencing read. The comparison was unfair in the other direction too: the baseline it beat had been given only the mutated sequence. The figure was withdrawn in the repository before it reached the paper."
          visual={
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-[#e5e7eb] border border-[#e5e7eb] rounded-xl overflow-hidden">
              <div className="bg-white p-5">
                <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">
                  What the decoder was given
                </p>
                <ul className="mt-3 space-y-2 text-[14px] leading-relaxed text-[#171717]">
                  <li>The noisy sequence</li>
                  <li>The secret key</li>
                  <li className="text-[#c2410c]">The unmutated amino-acid sequence</li>
                  <li className="text-[#c2410c]">The encoder&apos;s true carrier positions</li>
                </ul>
              </div>
              <div className="bg-white p-5">
                <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280]">
                  What a verifier actually holds
                </p>
                <ul className="mt-3 space-y-2 text-[14px] leading-relaxed text-[#171717]">
                  <li>The noisy sequence</li>
                  <li>The secret key</li>
                  <li className="text-[#6b7280]">Nothing else</li>
                  <li className="text-[#6b7280]">Nothing else</li>
                </ul>
              </div>
            </div>
            <p className="text-[14.5px] leading-[1.65] text-[#4b5563]">
              A key-only decoder was written to replace it, and two defects surfaced at once. The
              frame tracker wandered off the true reading frame even on clean sequences, deriving
              the wrong carriers where there was no damage at all. Worse, reading frames three
              apart are the same frame with the codon index shifted by one, so a single deletion
              was read as two insertions: the right bases, numbered wrongly, which misaligns every
              bit. Correcting the frame prior fixed both — carrier relock after a one-base deletion
              went from a Jaccard of 0.32 to 0.95.
            </p>
          </div>
          }
        >

          <Figures
            items={[
              {
                value: "0.32 → 0.95",
                label: "Carrier relock (Jaccard) after a single-base deletion, once the frame prior was corrected",
              },
              { value: "108", label: "Automated tests passing after the rewrite" },
              { value: "0", label: "Reference inputs the replacement decoder accepts" },
            ]}
          />
        </Phase>
        )}

        {/* ------------------------------------------------------ phase 04 */}
        {showPhase("04") && (
        <Phase
          id="phase-04"
          index="04"
          status="restored"
          horizontal={isHoriz}
          title="The blind re-run, on equal information"
          lede="All three arms were then measured on the same footing: key and sequenced DNA, nothing else. The key-only content-anchored decoder recovers 93.3% of payloads at a 0.1% indel rate and 68.7% at 0.5% — within 3.3 points of the oracle that had been quoted in its place. The HKDF index-permutation baseline, re-derived from the noisy sequence as a real verifier would have to, collapses to coin-flip bit recovery at every rate from 0.5% upward, because a permutation over indices desynchronises on the first indel."
          visual={
          <Plate
            title="Post-RS payload recovery by decoder, across indel rates"
            source="5 held-out genes × 30 trials × 4 rates = 600 trials per arm. A payload counts only when Reed–Solomon returns the exact 8-byte payload. Source: ml/artifacts/c1_blind_benchmark.json"
          >
            <ArmBars
              rows={THREE_ARM}
              metric="postRs"
              label="Post-RS payload recovery. At 0.1 percent indel the baseline recovers 34 percent, the blind decoder 93.33 and the oracle 93.33. At 0.5 percent: 2 percent, 68.67 and 72. At 2 percent every arm is unusable."
            />
          </Plate>
          }
          bottom={
          <Figures
            items={[
              { value: "93.3%", label: "Payloads recovered blind at a 0.1% indel rate", strong: true },
              { value: "68.7%", label: "Payloads recovered blind at 0.5% — the oracle reaches 72.0%" },
              {
                value: "2.0%",
                label: "What the index-permutation baseline recovers at that same 0.5% rate",
              },
            ]}
          />
          }
        >
          <Note kind="limit" title="It stops working at 2% indels">
            At a 2% indel rate the blind decoder recovers 10.7% of payloads and the oracle 12.0%.
            Neither is a usable claim; the robustness statement ends at roughly 1%.
          </Note>
        </Phase>
        )}

        {/* ------------------------------------------------------ phase 05 */}
        {showPhase("05") && (
        <Phase
          id="phase-05"
          index="05"
          status="novel"
          horizontal={isHoriz}
          title="A warden who already knows the algorithm"
          lede="Surviving noise is not the same as going unnoticed. The threat model assumes the adversary knows the embedding scheme and holds stamped samples; only the key is secret. Detectors are trained on the same scheme they are tested on, with a different watermark key and disjoint genes. A naive embedder — always take the rarest synonymous codon — is caught outright at 0.9996 AUC. HelixSign as shipped sits at 0.914. The distribution-preserving embedder changes which synonymous codon carries a bit so that the codon statistics of the corpus, the gene, or the local dicodon context are preserved while the same bits go in: context-conditioned DPE pulls the k-mer detector down to 0.736 and the 1D-CNN to 0.5625, within touching distance of chance."
          visual={
          <div className="space-y-5">
            <Plate
              title="Informed-warden detector AUC by embedding scheme"
              source="Matched condition: detector trained and tested on the same scheme, different watermark key, disjoint genes. 3 seeds, 64 carrier sites, 6 slack bits, 2,400 train / 568 test sequences. Source: ml/artifacts/informed_warden_v2.json"
            >
              <WardenBars rows={WARDEN} />
            </Plate>
            <p className="text-[14.5px] leading-[1.65] text-[#4b5563]">
              A neural codon model (1.53 bits per site on validation) supplies those proposals and
              doubles as its own warden: scoring sequences by model surprisal alone separates
              stamped from wild-type at an AUC of {NMC_SURPRISAL_AUC[0].auc.toFixed(4)} for global
              DPE, but only {NMC_SURPRISAL_AUC[3].auc.toFixed(4)} for the neural variant — near
              chance against the embedder built from the same model.
            </p>
            <p className="text-[14.5px] leading-[1.65] text-[#4b5563]">
              Quieter costs recovery. The stealth-tuned DP-HEDGES variant that pulls the k-mer
              detector to 0.919 returns 79.1% of carrier bits at a 0.5% indel rate against the
              89.5% the blind content-anchored decoder manages — and that 79.1% is itself a
              reference-assisted figure. This is the trade the next phase plots.
            </p>
          </div>
          }
        >

          <Note kind="new" title="Distribution-preserving embedding with context slack">
            The embedder spends a few bits of slack per block choosing codons whose statistics
            match the unstamped distribution it is conditioned on. The payload is unchanged; what
            changes is that the stamped corpus stops looking different from the unstamped one to a
            detector trained on exactly this scheme.
          </Note>

          <Figures
            items={[
              {
                value: "0.5625",
                label: "Best-case detector AUC — 1D-CNN against context-conditioned DPE",
                strong: true,
              },
              { value: "0.9996", label: "AUC against a naive embedder, for comparison" },
              { value: "1.53", label: "Bits per site, neural codon model validation score" },
            ]}
          />
        </Phase>
        )}

        {/* ------------------------------------------------------ phase 06 */}
        {showPhase("06") && (
        <Phase
          id="phase-06"
          index="06"
          status="broke"
          horizontal={isHoriz}
          title="What still breaks it"
          lede="Two limits are real and neither is closed. An adversary who can re-synthesize the gene can rewrite the carrier codons, and a watermark that must not perturb the biology has only so much room to hide in."
          visual={
          <div>
            <p className="text-[15px] leading-[1.65] text-[#4b5563]">
              Past a quarter of the carriers rewritten, no scheme here returns a payload. The honest
              reading: this is provenance evidence against noise, handling, and casual tampering —
              not a mark that survives a determined re-synthesis. That is a property of the
              substrate rather than of this implementation.
            </p>
            <Plate
              title="Detectability against recovery — the frontier the project walks"
              source="Each point is one configuration; hollow points were scored with the reference-assisted decoder and are upper bounds. Conditions differ per point and are printed beside it. Sources: ml/artifacts/phase5_experiments.json, c1_blind_benchmark.json, informed_warden_v2.json"
            >
              <FrontierPlot points={FRONTIER} />
            </Plate>
          </div>
          }
          bottom={
          <div>
            <div className="overflow-x-auto rounded-xl border border-[#e5e7eb] bg-white px-5 py-4">
              <table className="w-full min-w-[620px] text-left border-collapse">
                <caption className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280] text-left pb-3">
                  Biological cost per scheme
                </caption>
                <thead>
                  <tr className="border-y border-[#e5e7eb]">
                    <th className="py-2.5 pr-4 text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280] font-medium">
                      Scheme
                    </th>
                    <th className="py-2.5 px-3 text-right text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280] font-medium">
                      Δ GC (5′)
                    </th>
                    <th className="py-2.5 px-3 text-right text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280] font-medium">
                      New hairpins
                    </th>
                    <th className="py-2.5 px-3 text-right text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280] font-medium">
                      Forbidden motifs
                    </th>
                    <th className="py-2.5 px-3 text-right text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280] font-medium">
                      Homopolymer &gt; 4
                    </th>
                    <th className="py-2.5 pl-3 text-right text-[11px] font-mono uppercase tracking-[0.08em] text-[#6b7280] font-medium">
                      Δ CAI
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {FITNESS.map((f) => (
                    <tr key={f.scheme} className="border-b border-[#f3f4f6] last:border-b-0">
                      <td className="py-3 pr-4 text-[13.5px] text-[#171717]">{f.scheme}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[13px] text-[#171717]">
                        {f.gc5.toFixed(1)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[13px] text-[#171717]">
                        {f.hairpin}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[13px] text-[#171717]">
                        {f.forbidden}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[13px] text-[#171717]">
                        {f.homopolymer}%
                      </td>
                      <td className="py-3 pl-3 text-right font-mono tabular-nums text-[13px] text-[#171717]">
                        {f.cai > 0 ? "+" : ""}
                        {f.cai.toFixed(4)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Source>
              Rates are the share of stamped genes acquiring a new defect. Context-conditioned DPE
              holds GC content and hairpin structure exactly where the shipped scheme shifts them,
              and pays for it in forbidden motifs and homopolymer runs. Source:
              ml/artifacts/phase5_experiments.json
            </Source>
          </div>
          }
        >
          <Plate
            title="Bit recovery under an optimized re-encoding attack"
            source="All three arms are decoded reference-assisted, so these are upper bounds on what an attacker leaves behind. The 0% point is the unattacked sequence and is 100% by construction, not a measurement; every other point is measured. Post-RS payload recovery is 4% for HelixSign at 25% coverage and 0% everywhere beyond it. Source: ml/artifacts/phase5_experiments.json"
          >
            <AttackDecay series={ATTACK_SERIES} />
          </Plate>
        </Phase>
        )}

        {/* ------------------------------------------------------ phase 07 */}
        {showPhase("07") && (
        <Phase
          id="phase-07"
          index="07"
          status="standing"
          horizontal={isHoriz}
          title="Where it stands today"
          lede="The claims that survived their own audit, and the ones that are not claims yet."
          visual={
          <div className="rounded-xl border border-[#e5e7eb] bg-[#fafafa] p-6">
            <h3 className="text-[15px] font-semibold text-[#171717]">Not yet established</h3>
            <ul className="mt-4 space-y-3 text-[14.5px] leading-[1.65] text-[#4b5563]">
              <li className="flex gap-3">
                <span aria-hidden="true" className="mt-[11px] h-px w-4 shrink-0 bg-[#d4d4d8]" />
                <span>
                  <span className="text-[#171717]">No wet-lab validation.</span> Every number on
                  this page comes from a simulated substitution and indel channel, not from
                  synthesised and re-sequenced DNA.
                </span>
              </li>
              <li className="flex gap-3">
                <span aria-hidden="true" className="mt-[11px] h-px w-4 shrink-0 bg-[#d4d4d8]" />
                <span>
                  <span className="text-[#171717]">
                    The stealth-tuned variants are unmeasured blind.
                  </span>{" "}
                  DP-HEDGES results, including its 94.4% figure, were produced with the
                  reference-assisted decoder; a key-only run of that variant does not exist.
                </span>
              </li>
              <li className="flex gap-3">
                <span aria-hidden="true" className="mt-[11px] h-px w-4 shrink-0 bg-[#d4d4d8]" />
                <span>
                  <span className="text-[#171717]">Robustness ends near 1% indels.</span> At 2%,
                  payload recovery is 10.7%.
                </span>
              </li>
              <li className="flex gap-3">
                <span aria-hidden="true" className="mt-[11px] h-px w-4 shrink-0 bg-[#d4d4d8]" />
                <span>
                  <span className="text-[#171717]">Re-synthesis erases the mark.</span> An attacker
                  who rewrites more than a quarter of the carrier sites leaves nothing recoverable.
                </span>
              </li>
            </ul>
          </div>
          }
        >
          <Figures
            items={[
              {
                value: `${STANDING.blindPostRs01.toFixed(1)}%`,
                label: "Payload recovery at 0.1% indel, key and sequence only",
                strong: true,
              },
              {
                value: `${STANDING.blindPostRs05.toFixed(1)}%`,
                label: "Payload recovery at 0.5% indel, key and sequence only",
                strong: true,
              },
              {
                value: `${STANDING.oracleGap} pts`,
                label: "Cost of blind verification against the reference-assisted oracle",
              },
              {
                value: `${STANDING.cnnAucBest}`,
                label: "Best-case detector AUC under the informed warden (0.5 is chance)",
              },
              {
                value: `${STANDING.proteinIdentity}%`,
                label: "Protein identity across every stamped construct",
              },
              { value: STANDING.multiHost, label: "Multi-host round trips exact and protein-invariant" },
            ]}
          />

          <div className="mt-10 flex flex-wrap gap-3">
            <Link
              href="/benchmark"
              className="bg-[#171717] hover:bg-[#262626] text-white font-medium px-5 py-2.5 rounded-lg transition-colors text-sm"
            >
              Steganalysis benchmark in full
            </Link>
            <Link
              href="/simulation?mode=codon-channel"
              className="bg-white hover:bg-[#fafafa] border border-[#e5e7eb] text-[#171717] font-medium px-5 py-2.5 rounded-lg transition-colors text-sm"
            >
              Run the channel simulation
            </Link>
          </div>
        </Phase>
        )}
      </main>

      <footer className="border-t border-[#e5e7eb]">
        <div className="mx-auto max-w-6xl px-6 py-10 text-[12px] font-mono leading-relaxed text-[#6b7280]">
          Figures are reproduced from committed artifacts under ml/artifacts/ and regenerate with
          the benchmark scripts in ml/training/. Held-out genes: b0568, b0930, b1703, b2022, b3920
          (E. coli K-12 RefSeq).
        </div>
      </footer>
    </div>
  );
}
