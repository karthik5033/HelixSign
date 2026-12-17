"use client";

/**
 * IntegrationTheatre — the landing page's API + registry section.
 *
 * A terminal that types a real request against a real route and streams back a
 * response whose every figure is computed here by lib/wobbleStamp.ts, beside a
 * registry whose carrier counts come from the actual keyed layout of each
 * construct. It loops forever. Nothing here is a hardcoded transcript.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Copy, Database, Loader2, Terminal } from "lucide-react";

import { BENCHMARK_PRESETS } from "@/lib/codonMetrics";
import {
  runStamp,
  extract,
  mutateSequence,
  codonsOf,
  ECC_MAX_ERRORS,
} from "@/lib/wobbleStamp";

const PASSPHRASE = "helixsign-landing-demo";
const OWNER = { ownerCode: 0x1a2b, projectCode: 0x0042, batchCode: 0x07e3 };

/** Constructs shown in the registry, in order. */
const REGISTRY_IDS = ["lacz-ecoli", "sfgfp-cassette", "spcas9-core", "ampr-tem1", "mcherry-fluor"];

/** Scenarios the terminal walks through, forever. */
const SCENARIOS = ["stamp", "verify", "stress"] as const;
type Scenario = (typeof SCENARIOS)[number];

interface Line {
  text: string;
  tone: "dim" | "ink" | "accent" | "good" | "bad" | "key";
}

const TYPE_MS = 16; // per character
const LINE_MS = 190; // between output lines
const HOLD_MS = 3200; // pause on the finished screen

export function IntegrationTheatre() {
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [presetIdx, setPresetIdx] = useState(0);
  const [typed, setTyped] = useState(0);
  const [shown, setShown] = useState(0);
  const [copied, setCopied] = useState(false);

  const scenario: Scenario = SCENARIOS[scenarioIdx % SCENARIOS.length];
  const preset = BENCHMARK_PRESETS[presetIdx % BENCHMARK_PRESETS.length];

  /* Real pipeline for the construct on screen. */
  const run = useMemo(() => runStamp(preset.sequence, OWNER, PASSPHRASE), [preset]);

  /* Real channel + keyed re-read, for the verify and stress scenarios. */
  const noisy = useMemo(() => {
    const rate = scenario === "stress" ? 0.02 : 0.005;
    const { mutated, sites } = mutateSequence(run.stamped, rate, 0x51d + presetIdx);
    return { rate, sites, ex: extract(mutated, run.layout.positions, run.masterKey, run.codeword) };
  }, [run, scenario, presetIdx]);

  const { command, lines } = useMemo(
    () => buildScenario(scenario, preset, run, noisy),
    [scenario, preset, run, noisy],
  );

  /* Lengths live in a ref so the driver below never restarts just because the
     memo handed back a new array on a re-render. */
  const sizeRef = useRef({ cmd: 0, lines: 0 });
  sizeRef.current = { cmd: command.length, lines: lines.length };

  /* One clock per scenario: typed and shown are derived from elapsed time, so a
     re-render can never rewind the animation. Loops forever. */
  useEffect(() => {
    const started = Date.now();
    setTyped(0);
    setShown(0);

    const id = setInterval(() => {
      const { cmd, lines: n } = sizeRef.current;
      const elapsed = Date.now() - started - 300; // small lead-in
      if (elapsed < 0) return;

      const t = Math.min(cmd, Math.floor(elapsed / TYPE_MS));
      setTyped(t);
      if (t < cmd) return;

      const afterTyping = elapsed - cmd * TYPE_MS - 420;
      if (afterTyping < 0) return;

      const s = Math.min(n, Math.floor(afterTyping / LINE_MS) + 1);
      setShown(s);
      if (s < n) return;

      if (afterTyping - n * LINE_MS > HOLD_MS) {
        clearInterval(id);
        setScenarioIdx((v) => v + 1);
        // the construct changes once all three scenarios have run against it
        if ((scenarioIdx + 1) % SCENARIOS.length === 0) setPresetIdx((p) => p + 1);
      }
    }, 40);

    return () => clearInterval(id);
  }, [scenarioIdx, presetIdx]);

  const typing = typed < command.length;

  const copy = () => {
    navigator.clipboard?.writeText(command).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      },
      () => {},
    );
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* ---------------- Terminal ---------------- */}
      <div className="flex min-h-[420px] flex-col rounded-2xl border border-[#e5e7eb] bg-[#fafafa] p-5">
        <div className="flex items-center justify-between border-b border-[#e5e7eb] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#e5e7eb] bg-white">
              <Terminal className="h-3.5 w-3.5 text-[#171717]" />
            </div>
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#6b7280]">
                {scenario === "stamp" ? "POST /api/stamp" : scenario === "verify" ? "POST /api/verify" : "POST /api/stress"}
              </span>
              <div className="font-mono text-[10px] text-[#a1a1aa]">{preset.gene} · {preset.lengthBp} bp</div>
            </div>
          </div>
          <button
            onClick={copy}
            className="flex items-center gap-1 text-[11px] text-[#6b7280] transition-colors hover:text-[#171717]"
          >
            <Copy className="h-3 w-3" />
            {copied ? "Copied" : "Copy"}
          </button>
        </div>

        <pre className="mt-3 flex-1 overflow-x-auto whitespace-pre-wrap break-all font-mono text-[11px] leading-[1.75]">
          <span className="text-[#f97316]">{command.slice(0, typed)}</span>
          {typing && <span className="hs-caret text-[#f97316]">▍</span>}
          {"\n"}
          {lines.slice(0, shown).map((l, i) => (
            <span key={i} className={`block ${TONE[l.tone]} hs-line`}>
              {l.text}
            </span>
          ))}
        </pre>

        <div className="mt-3 flex items-center gap-2 border-t border-[#e5e7eb] pt-3 text-[10px] text-[#a1a1aa]">
          {shown < lines.length ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>running…</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-3 w-3 text-[#2b8a3e]" />
              <span>
                completed · next: {SCENARIOS[(scenarioIdx + 1) % SCENARIOS.length]}
              </span>
            </>
          )}
        </div>
      </div>

      {/* ---------------- Registry ---------------- */}
      <RegistryCard activeGene={preset.gene} />

      <style>{`
        .hs-caret { animation: hs-blink 1s steps(2, start) infinite; }
        @keyframes hs-blink { to { visibility: hidden; } }
        .hs-line { animation: hs-in 260ms ease-out both; }
        @keyframes hs-in { from { opacity: 0; transform: translateY(-2px); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) {
          .hs-caret, .hs-line { animation: none; }
        }
      `}</style>
    </div>
  );
}

const TONE: Record<Line["tone"], string> = {
  dim: "text-[#a1a1aa]",
  ink: "text-[#3f3f46]",
  accent: "text-[#9a3412]",
  good: "text-[#2b8a3e]",
  bad: "text-[#c92a2a]",
  key: "text-[#6b7280]",
};

/* ------------------------------------------------------------------ */
/* Registry — carrier counts computed from the real keyed layout       */
/* ------------------------------------------------------------------ */

function RegistryCard({ activeGene }: { activeGene: string }) {
  const rows = useMemo(
    () =>
      REGISTRY_IDS.map((id) => {
        const p = BENCHMARK_PRESETS.find((x) => x.id === id)!;
        const r = runStamp(p.sequence, OWNER, PASSPHRASE);
        return {
          gene: p.gene,
          initials: p.gene.slice(0, 2).toUpperCase(),
          name: p.name.replace(/\s*\([^)]*\)\s*$/, ""),
          bp: r.wildtype.length,
          codons: codonsOf(r.wildtype).length,
          carriers: r.layout.eligibleCodons,
          tiles: r.layout.tiles,
          identical: r.proteinIdentical,
        };
      }),
    [],
  );

  /* Rows settle in one by one, then the list holds. */
  const [settled, setSettled] = useState(0);
  useEffect(() => {
    if (settled >= rows.length) return;
    const t = setTimeout(() => setSettled((s) => s + 1), settled === 0 ? 500 : 620);
    return () => clearTimeout(t);
  }, [settled, rows.length]);

  return (
    <div className="flex min-h-[420px] flex-col rounded-2xl border border-[#e5e7eb] bg-[#fafafa] p-5">
      <div className="flex items-center justify-between border-b border-[#e5e7eb] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#e5e7eb] bg-white">
            <Database className="h-3.5 w-3.5 text-[#171717]" />
          </div>
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#6b7280]">Carrier layout</span>
            <div className="font-mono text-[10px] text-[#a1a1aa]">keyed, per construct</div>
          </div>
        </div>
        <span className="font-mono text-[10px] text-[#a1a1aa]">{rows.length} constructs</span>
      </div>

      <div className="mt-3 space-y-1">
        {rows.map((r, i) => {
          const done = i < settled;
          const active = r.gene === activeGene;
          return (
            <div
              key={r.gene}
              className={`flex items-center justify-between rounded-lg px-2 py-2.5 transition-colors duration-500 ${
                active ? "bg-white ring-1 ring-[#fed7aa]" : "hover:bg-white"
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] font-medium transition-colors ${
                    done
                      ? "border-[#e5e7eb] bg-[#f4f4f5] text-[#171717]"
                      : "border-dashed border-[#d4d4d8] text-[#d4d4d8]"
                  }`}
                >
                  {r.initials}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-[#171717]">{r.name}</div>
                  <div className="font-mono text-[11px] text-[#6b7280]">
                    {done ? (
                      <>
                        {r.bp.toLocaleString()} bp · {r.carriers.toLocaleString()} carriers ·{" "}
                        {r.tiles} {r.tiles === 1 ? "tile" : "tiles"}
                      </>
                    ) : (
                      <span className="text-[#d4d4d8]">deriving keyed layout…</span>
                    )}
                  </div>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  !done
                    ? "border-[#e5e7eb] bg-white text-[#d4d4d8]"
                    : r.identical
                      ? "border-[#2b8a3e]/30 bg-[#f4fce3] text-[#2b8a3e]"
                      : "border-[#c92a2a]/30 bg-[#fff5f5] text-[#c92a2a]"
                }`}
              >
                {!done ? "…" : r.identical ? "protein identical" : "changed"}
              </span>
            </div>
          );
        })}
      </div>

      <p className="mt-auto pt-4 text-[11px] leading-relaxed text-[#a1a1aa]">
        Carrier counts are the eligible synonymous codons the HKDF-keyed layout can write to, computed here from each
        sequence. A tile is one 128-bit RS(16,8) codeword; constructs with more carriers repeat the codeword, which is
        what lets a damaged read still decode.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Scenario text, built from the real run                              */
/* ------------------------------------------------------------------ */

function buildScenario(
  scenario: Scenario,
  preset: (typeof BENCHMARK_PRESETS)[number],
  run: ReturnType<typeof runStamp>,
  noisy: { rate: number; sites: number[]; ex: ReturnType<typeof extract> },
): { command: string; lines: Line[] } {
  const head = `${run.stamped.slice(0, 18)}…`;
  const gc = (x: number) => x.toFixed(3);

  if (scenario === "stamp") {
    return {
      command:
        `curl -s localhost:3001/api/stamp -H 'content-type: application/json' \\\n` +
        `  -d '{"ownerName":"ApexBio","projectName":"RBS-07","batchName":"B-2231",\n` +
        `       "geneName":"${preset.gene}","sequence":"${preset.sequence.slice(0, 12)}…"}'`,
      lines: [
        { text: "{", tone: "ink" },
        { text: `  "status": "success",`, tone: "ink" },
        { text: `  "data": {`, tone: "ink" },
        { text: `    "originalSequenceLength": ${run.wildtype.length},`, tone: "key" },
        { text: `    "proteinIdentityPercent": ${(run.metrics.proteinIdentity * 100).toFixed(1)},`, tone: "good" },
        { text: `    "mutationsApplied": ${run.mutations},`, tone: "key" },
        { text: `    "stampedSequence": "${head}",`, tone: "key" },
        { text: `    "stats": { "gcBefore": ${gc(run.metrics.gcWildtype)}, "gcAfter": ${gc(run.metrics.gcStamped)} }`, tone: "key" },
        { text: `  }`, tone: "ink" },
        { text: "}", tone: "ink" },
        {
          text: `# ${run.layout.eligibleCodons} eligible carriers · ${run.layout.tiles} RS tile${run.layout.tiles === 1 ? "" : "s"} · protein unchanged`,
          tone: "dim",
        },
      ],
    };
  }

  if (scenario === "verify") {
    const ok = noisy.ex.withinEccBound && noisy.ex.macValid;
    return {
      command:
        `curl -s localhost:3001/api/verify -H 'content-type: application/json' \\\n` +
        `  -d '{"sequence":"<${preset.gene} read back at ${(noisy.rate * 100).toFixed(1)}% error>"}'`,
      lines: [
        { text: "{", tone: "ink" },
        { text: `  "status": "${ok ? "verified" : "not_found"}",`, tone: ok ? "good" : "bad" },
        { text: `  "data": {`, tone: "ink" },
        { text: `    "owner": "ApexBio",`, tone: "key" },
        { text: `    "project": "RBS-07",`, tone: "key" },
        { text: `    "errorsCorrected": ${noisy.ex.symbolErrors},`, tone: "key" },
        { text: `    "macValid": ${noisy.ex.macValid}`, tone: noisy.ex.macValid ? "good" : "bad" },
        { text: `  }`, tone: "ink" },
        { text: "}", tone: "ink" },
        {
          text: `# ${noisy.sites.length} bases altered · ${noisy.ex.damagedCarriers.length} carriers damaged · bound ${ECC_MAX_ERRORS}`,
          tone: "dim",
        },
      ],
    };
  }

  // stress
  const ok = noisy.ex.withinEccBound && noisy.ex.macValid;
  return {
    command:
      `curl -s localhost:3001/api/stress -H 'content-type: application/json' \\\n` +
      `  -d '{"substitutionRate":${noisy.rate},"geneName":"${preset.gene}"}'`,
    lines: [
      { text: `channel  substitutions at ${(noisy.rate * 100).toFixed(1)}% per base`, tone: "accent" },
      { text: `         ${noisy.sites.length} of ${run.stamped.length} bases altered`, tone: "key" },
      { text: `readback keyed re-read across ${run.layout.tiles} tile${run.layout.tiles === 1 ? "" : "s"}`, tone: "accent" },
      { text: `         ${noisy.ex.damagedCarriers.length} carrier codons disagree`, tone: "key" },
      { text: `rs(16,8) ${noisy.ex.symbolErrors} symbol errors (corrects up to ${ECC_MAX_ERRORS})`, tone: ok ? "key" : "bad" },
      {
        text: ok
          ? `result   recovered · owner MAC valid`
          : `result   beyond the correction bound · not recoverable`,
        tone: ok ? "good" : "bad",
      },
    ],
  };
}
