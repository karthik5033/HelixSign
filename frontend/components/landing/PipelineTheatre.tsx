"use client";

/**
 * PipelineTheatre — the landing page's "one unified pipeline" section.
 *
 * Every figure on screen is computed here, in the browser, by lib/wobbleStamp.ts
 * (the faithful port of backend/src/core). Nothing is scripted or timed to look
 * busy: the stage strip advances only after the stage's own work has produced a
 * result, and the loop restarts with a new construct and a new noise level.
 */

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Binary,
  CheckCircle2,
  Dna,
  KeyRound,
  Pause,
  Play,
  Radar,
  ShieldAlert,
  ShieldCheck,
  Waves,
  type LucideIcon,
} from "lucide-react";

import { BENCHMARK_PRESETS } from "@/lib/codonMetrics";
import {
  runStamp,
  extract,
  mutateSequence,
  toHex,
  unpackPayload,
  codonsOf,
  ECC_MAX_ERRORS,
  ECC_DATA_BYTES,
  ECC_PARITY_BYTES,
  ECC_CODEWORD_BYTES,
} from "@/lib/wobbleStamp";

/* ------------------------------------------------------------------ */
/* Cycle plan                                                          */
/* ------------------------------------------------------------------ */

const PASSPHRASE = "helixsign-landing-demo";

/** Owner / project / batch codes, rotated per cycle so the payload really changes. */
const OWNERS = [
  { label: "Ginkgo / RBS-07 / B-2231", ownerCode: 0x1a2b, projectCode: 0x0042, batchCode: 0x07e3 },
  { label: "Twist / CDS-12 / B-0518", ownerCode: 0x2f10, projectCode: 0x00c7, batchCode: 0x0202 },
  { label: "Amyris / TRP-03 / B-9004", ownerCode: 0x51aa, projectCode: 0x0311, batchCode: 0x2334 },
];

/** Per-base substitution rates, walked in order so the loop shows recovery degrading. */
const NOISE = [0, 0.002, 0.005, 0.01, 0.02];

const PRESET_IDS = ["sfgfp-cassette", "mcherry-fluor", "ampr-tem1", "lacz-ecoli"];

interface Stage {
  id: string;
  label: string;
  icon: LucideIcon;
  /** How long this stage is held on screen, in ms. */
  dwell: number;
}

const STAGES: Stage[] = [
  { id: "ingest", label: "Ingest CDS", icon: Dna, dwell: 2600 },
  { id: "key", label: "Derive key", icon: KeyRound, dwell: 2600 },
  { id: "ecc", label: "RS(16,8)", icon: Binary, dwell: 2600 },
  { id: "embed", label: "Embed carriers", icon: Activity, dwell: 3400 },
  { id: "channel", label: "Sequencing noise", icon: Waves, dwell: 3000 },
  { id: "recover", label: "Read back", icon: Radar, dwell: 4200 },
];

/** Codons drawn in the strip. Sized so the strip column matches the readout column. */
const STRIP_CODONS = 160;

const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;
const hex16 = (n: number) => `0x${n.toString(16).padStart(4, "0").toUpperCase()}`;

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export function PipelineTheatre() {
  const [cycle, setCycle] = useState(0);
  const [stage, setStage] = useState(0);
  const [playing, setPlaying] = useState(true);

  const preset =
    BENCHMARK_PRESETS.find((p) => p.id === PRESET_IDS[cycle % PRESET_IDS.length]) ?? BENCHMARK_PRESETS[0];
  const owner = OWNERS[cycle % OWNERS.length];
  const rate = NOISE[cycle % NOISE.length];

  /* The real pipeline: HKDF → payload+MAC → RS(16,8) → keyed carriers → codon swap. */
  const run = useMemo(() => runStamp(preset.sequence, owner, PASSPHRASE), [preset, owner]);

  /* The real channel + keyed re-read of the damaged construct. */
  const read = useMemo(() => {
    const { mutated, sites } = mutateSequence(run.stamped, rate, 0x5eed + cycle);
    return {
      mutated,
      sites,
      extraction: extract(mutated, run.layout.positions, run.masterKey, run.codeword),
    };
  }, [run, rate, cycle]);

  /* Advance the stage strip; wrap to the next construct. Runs forever. */
  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => {
      setStage((s) => {
        if (s + 1 < STAGES.length) return s + 1;
        setCycle((c) => c + 1);
        return 0;
      });
    }, STAGES[stage].dwell);
    return () => window.clearTimeout(id);
  }, [playing, stage, cycle]);

  const ex = read.extraction;
  const decoded = unpackPayload(ex.payload);
  const recovered = ex.withinEccBound && ex.macValid;

  /* Codon window: the first carriers, so the strip shows real positions. */
  const strip = useMemo(() => {
    const wt = codonsOf(run.wildtype);
    const st = codonsOf(run.stamped);
    const rd = codonsOf(read.mutated);
    const carrier = new Map(run.edits.map((e) => [e.codonIndex, e]));
    const damaged = new Set(ex.damagedCarriers);
    const start = 1;
    return Array.from({ length: Math.min(STRIP_CODONS, wt.length - start) }, (_, i) => {
      const idx = start + i;
      const edit = carrier.get(idx);
      return {
        idx,
        wt: wt[idx],
        st: st[idx],
        rd: rd[idx],
        isCarrier: !!edit,
        bit: edit?.bit,
        edited: !!edit && !edit.silent,
        damaged: damaged.has(idx),
        noisy: rd[idx] !== st[idx],
      };
    });
  }, [run, read, ex]);

  const stageId = STAGES[stage].id;
  const revealUpTo = (id: string) => STAGES.findIndex((s) => s.id === id) <= stage;

  return (
    <div className="text-left">
      {/* Stage strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {STAGES.map((s, i) => {
            const Icon = s.icon;
            const done = i < stage;
            const live = i === stage;
            return (
              <button
                key={s.id}
                onClick={() => {
                  setPlaying(false);
                  setStage(i);
                }}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                  live
                    ? "border-[#f97316] bg-[#fff7ed] text-[#9a3412]"
                    : done
                      ? "border-[#e5e7eb] bg-[#fafafa] text-[#52525b]"
                      : "border-[#e5e7eb] bg-white text-[#a1a1aa]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                {s.label}
                {live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#f97316]" />}
              </button>
            );
          })}
        </div>
        <button
          onClick={() => setPlaying((p) => !p)}
          className="flex items-center gap-1.5 rounded-full border border-[#e5e7eb] px-3 py-1.5 text-xs font-medium text-[#52525b] hover:text-[#171717]"
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {playing ? "Pause loop" : "Resume loop"}
        </button>
      </div>

      {/* Construct header */}
      <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-[#e5e7eb] pb-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-sm font-semibold text-[#171717]">{preset.name}</span>
          <span className="font-mono text-[11px] text-[#6b7280]">
            {run.wildtype.length} bp · {codonsOf(run.wildtype).length} codons
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#6b7280]">
          run {cycle + 1} · noise {rate === 0 ? "none" : pct(rate, 1)} per base
        </span>
      </div>

      {/* Every row below is always rendered, filling in as its stage computes, so the
          height never changes and no card is stretched over empty space. */}
      <div className="mt-5 grid items-stretch gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ---------------- Left: Codon strip + Verdict ---------------- */}
        <div className="flex flex-col gap-3">
          <div className="rounded-2xl border border-[#e5e7eb] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#52525b]">
              Codons {strip[0]?.idx}–{strip[strip.length - 1]?.idx}
            </h3>
            <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-[#6b7280]">
              <Legend swatch="#fed7aa" label="carrier" />
              <Legend swatch="#f97316" label="codon swapped" />
              <Legend swatch="#fecaca" label="hit by noise" />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-1">
            {strip.map((c) => {
              const showStamped = revealUpTo("embed");
              const showNoise = revealUpTo("channel") && c.noisy;
              const text = showNoise ? c.rd : showStamped ? c.st : c.wt;
              const bg = showNoise
                ? "#fecaca"
                : showStamped && c.edited
                  ? "#f97316"
                  : revealUpTo("key") && c.isCarrier
                    ? "#fed7aa"
                    : "#f4f4f5";
              const fg = showStamped && c.edited && !showNoise ? "#ffffff" : "#3f3f46";
              return (
                <span
                  key={c.idx}
                  title={`codon ${c.idx}${c.isCarrier ? ` · carrier bit ${c.bit}` : ""}${
                    c.wt !== c.st ? ` · ${c.wt}→${c.st}` : ""
                  }${c.noisy ? ` · read as ${c.rd}` : ""}`}
                  className="rounded px-1.5 py-1 font-mono text-[11px] leading-none transition-colors duration-500"
                  style={{ background: bg, color: fg }}
                >
                  {text}
                </span>
              );
            })}
          </div>

          {/* Three lines are reserved so the narration never resizes the card. */}
          <p className="mt-4 min-h-[3.2rem] text-xs leading-relaxed text-[#6b7280]">
            {explain(stageId, run, read, ex)}
          </p>

          {/* Bit lane: what the carriers actually spell out */}
          <div className="mt-4 rounded-xl border border-[#e5e7eb] bg-[#fafafa] p-3">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#6b7280]">
              <span>128-bit codeword</span>
              <span>
                {ECC_DATA_BYTES} data + {ECC_PARITY_BYTES} parity bytes
              </span>
            </div>
            <div className="mt-2 break-all font-mono text-[11px] text-[#3f3f46]">
              {revealUpTo("ecc") ? (
                toHex(run.codeword).replace(/(..)/g, "$1 ").trim()
              ) : (
                <span className="text-[#d4d4d8]">{"·· ".repeat(ECC_CODEWORD_BYTES).trim()}</span>
              )}
            </div>
            <div className="mt-2 break-all font-mono text-[11px]">
              <span className="text-[#6b7280]">read back </span>
              {revealUpTo("recover") ? (
                Array.from(ex.codeword).map((b, i) => (
                  <span key={i} className={b === run.codeword[i] ? "text-[#3f3f46]" : "font-bold text-[#c92a2a]"}>
                    {b.toString(16).padStart(2, "0")}{" "}
                  </span>
                ))
              ) : (
                <span className="text-[#d4d4d8]">{"·· ".repeat(ECC_CODEWORD_BYTES).trim()}</span>
              )}
            </div>
          </div>
          </div>

          {/* Verdict */}
          <div
            className={`flex-1 rounded-2xl border p-5 transition-colors ${
              !revealUpTo("recover")
                ? "border-[#e5e7eb] bg-[#fafafa]"
                : recovered
                  ? "border-[#2b8a3e]/30 bg-[#f4fce3]"
                  : "border-[#c92a2a]/30 bg-[#fff5f5]"
            }`}
          >
            {(() => {
              const done = revealUpTo("recover");
              const Icon = !done ? Radar : recovered ? ShieldCheck : ShieldAlert;
              const ink = !done ? "#a1a1aa" : recovered ? "#2b8a3e" : "#c92a2a";
              return (
                <>
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4" style={{ color: ink }} />
                    <span className="text-sm font-semibold" style={{ color: ink }}>
                      {!done ? "Awaiting read-back…" : recovered ? "Ownership recovered" : "Beyond the RS bound"}
                    </span>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-lg bg-white/70 px-3 py-2 border border-black/5">
                      <dt className="text-[10px] font-mono uppercase tracking-wider text-[#6b7280]">Owner</dt>
                      <dd className={`mt-0.5 font-mono text-xs font-medium ${!done ? "text-[#a1a1aa]" : "text-[#171717]"}`}>
                        {!done ? "—" : hex16(decoded.ownerCode)}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-white/70 px-3 py-2 border border-black/5">
                      <dt className="text-[10px] font-mono uppercase tracking-wider text-[#6b7280]">Project</dt>
                      <dd className={`mt-0.5 font-mono text-xs font-medium ${!done ? "text-[#a1a1aa]" : "text-[#171717]"}`}>
                        {!done ? "—" : hex16(decoded.projectCode)}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-white/70 px-3 py-2 border border-black/5">
                      <dt className="text-[10px] font-mono uppercase tracking-wider text-[#6b7280]">Batch</dt>
                      <dd className={`mt-0.5 font-mono text-xs font-medium ${!done ? "text-[#a1a1aa]" : "text-[#171717]"}`}>
                        {!done ? "—" : hex16(decoded.batchCode)}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-white/70 px-3 py-2 border border-black/5">
                      <dt className="text-[10px] font-mono uppercase tracking-wider text-[#6b7280]">MAC check</dt>
                      <dd className={`mt-0.5 font-mono text-xs font-medium ${!done ? "text-[#a1a1aa]" : ex.macValid ? "text-[#2b8a3e]" : "text-[#c92a2a]"}`}>
                        {!done ? "—" : ex.macValid ? "valid" : "failed"}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-3 text-[11px] leading-relaxed text-[#6b7280]">
                    {!done
                      ? "The keyed re-read has not run yet for this construct."
                      : recovered
                        ? `Registered as ${owner.label}. ${ex.symbolErrors} symbol error${
                            ex.symbolErrors === 1 ? "" : "s"
                          } stayed inside the RS(16,8) correction bound of ${ECC_MAX_ERRORS}.`
                        : `${ex.symbolErrors} symbol errors exceed the RS(16,8) bound of ${ECC_MAX_ERRORS}, so this tile cannot be corrected.`}
                  </p>
                </>
              );
            })()}
          </div>
        </div>

        {/* ---------------- Live readout ---------------- */}
        <div className="flex flex-col">
          <div className="flex-1 rounded-2xl border border-[#e5e7eb] bg-white p-5 flex flex-col justify-between">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#52525b]">Measured on this run</h3>
              <dl className="mt-3 space-y-2.5">
              <Row k="Eligible carrier codons" v={`${run.layout.eligibleCodons}`} />
              <Row k="Codeword tiles" v={`${run.layout.tiles}`} />
              <Row k="Carrier key (HKDF)" v={run.carrierKeyHex} mono pending={!revealUpTo("key")} />
              <Row k="Payload" v={toHex(run.payload)} mono pending={!revealUpTo("key")} />
              <Row k="Codons actually swapped" v={`${run.mutations}`} pending={!revealUpTo("embed")} />
              <Row
                k="Protein identity"
                v={pct(run.metrics.proteinIdentity, 1)}
                good={run.proteinIdentical}
                pending={!revealUpTo("embed")}
              />
              <Row
                k="GC content"
                v={`${pct(run.metrics.gcWildtype)} → ${pct(run.metrics.gcStamped)}`}
                pending={!revealUpTo("embed")}
              />
              <Row
                k="CAI"
                v={`${run.metrics.caiWildtype.toFixed(3)} → ${run.metrics.caiStamped.toFixed(3)}`}
                pending={!revealUpTo("embed")}
              />
              <Row k="Bases hit by noise" v={`${read.sites.length}`} pending={!revealUpTo("channel")} />
              <Row k="Damaged carriers" v={`${ex.damagedCarriers.length}`} pending={!revealUpTo("recover")} />
              <Row
                k="Symbol errors"
                v={`${ex.symbolErrors} of ${ECC_CODEWORD_BYTES} (bound ${ECC_MAX_ERRORS})`}
                good={ex.withinEccBound}
                pending={!revealUpTo("recover")}
              />
              </dl>
            </div>
          </div>
        </div>
      </div>

      {/* Honest footer */}
      <p className="mt-4 text-[11px] leading-relaxed text-[#a1a1aa]">
        Computed in your browser by <span className="font-mono">lib/wobbleStamp.ts</span>, a port of{" "}
        <span className="font-mono">backend/src/core</span>: same HKDF-SHA256 derivation, 64-bit payload with a
        truncated HMAC, RS(16,8) over GF(256) and keyed carrier permutation. It checks whether the errors fall inside
        the correction bound rather than running the full decoder, and the demo passphrase replaces the server&apos;s
        master key. Corpus-level detectability is measured separately —{" "}
        <Link href="/benchmark" className="text-[#f97316] underline-offset-2 hover:underline">
          see the benchmark
        </Link>
        .
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */

/** `pending` keeps the row in place with a dash until its stage has run. */
function Row({
  k,
  v,
  mono,
  good,
  pending,
}: {
  k: string;
  v: string;
  mono?: boolean;
  good?: boolean;
  pending?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-xs">
      <dt className={`shrink-0 ${pending ? "text-[#d4d4d8]" : "text-[#6b7280]"}`}>{k}</dt>
      <dd
        className={`truncate text-right ${mono ? "font-mono text-[11px]" : "font-medium"} ${
          pending
            ? "text-[#d4d4d8]"
            : good === undefined
              ? "text-[#171717]"
              : good
                ? "text-[#2b8a3e]"
                : "text-[#c92a2a]"
        }`}
      >
        {pending ? "—" : v}
      </dd>
    </div>
  );
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: swatch }} />
      {label}
    </span>
  );
}

function explain(
  stageId: string,
  run: ReturnType<typeof runStamp>,
  read: { sites: number[] },
  ex: ReturnType<typeof extract>,
): string {
  switch (stageId) {
    case "ingest":
      return `The coding sequence is read in frame. ${run.layout.eligibleCodons} of ${
        codonsOf(run.wildtype).length
      } codons have a synonymous partner that can carry a bit without changing the protein.`;
    case "key":
      return `HKDF-SHA256 derives a carrier key from the master key and the sequence length, then permutes the eligible codons. Without the key these positions look like ordinary codon choices.`;
    case "ecc":
      return `Owner, project and batch codes pack into 64 bits with a truncated HMAC. Reed-Solomon adds ${ECC_PARITY_BYTES} parity bytes, so the 128-bit codeword survives up to ${ECC_MAX_ERRORS} bad symbols per tile.`;
    case "embed":
      return `The codeword repeats across ${run.layout.tiles} tiles. Only ${run.mutations} codons actually changed — the rest already spelled the right bit. The translated protein is ${
        run.proteinIdentical ? "byte-for-byte identical" : "not identical"
      }.`;
    case "channel":
      return `${read.sites.length} base${read.sites.length === 1 ? "" : "s"} were substituted, simulating sequencing error and handling noise. Some land on carrier codons, some do not.`;
    case "recover":
      return `A keyed re-read recovers each bit by confidence-weighted majority vote across the tiles. ${ex.damagedCarriers.length} carrier${
        ex.damagedCarriers.length === 1 ? "" : "s"
      } disagreed with what was written, leaving ${ex.symbolErrors} symbol error${
        ex.symbolErrors === 1 ? "" : "s"
      } in the codeword.`;
    default:
      return "";
  }
}
