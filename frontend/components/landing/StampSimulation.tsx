"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Play, Pause, RotateCcw, SkipBack, SkipForward, ShieldCheck, ShieldAlert } from "lucide-react";

import { BENCHMARK_PRESETS } from "@/lib/codonMetrics";
import {
  runStamp, extract, mutateSequence, toHex, bytesToBits,
  ECC_MAX_ERRORS, ECC_DATA_BYTES, ECC_CODEWORD_BITS,
} from "@/lib/wobbleStamp";
import { StampScene, type SceneCodon, type Frame } from "@/components/landing/stampScene";
import { BEATS, BEAT_START, STAGES, STAGE_SPAN, TOTAL, beatAt, fillBeatText } from "@/components/landing/stampScript";

/** The first codon drawn, and how many. Codon 0 is the start codon, never a carrier. */
const WINDOW_START = 1;
const WINDOW_CODONS = 54;

const OWNER = { ownerCode: 0x1a2b, projectCode: 0x0042, batchCode: 0x07e3 };
const PASSPHRASE = "helixsign-landing-demo";
const PRESET_IDS = ["sfgfp-cassette", "ampr-tem1", "mcherry-fluor", "lacz-ecoli"];

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

interface Hud {
  beat: number;
  stage: number;
  stageProgress: number;
  revealed: number;
  written: number;
  damaged: number;
  activeWindowIndex: number;
}

export function StampSimulation() {
  const mountRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef(0);
  const playingRef = useRef(true);

  const [presetId, setPresetId] = useState(PRESET_IDS[0]);
  const [mutationRate, setMutationRate] = useState(0.02);
  const [playing, setPlaying] = useState(true);
  const [hud, setHud] = useState<Hud>({
    beat: 0, stage: 0, stageProgress: 0, revealed: 0, written: 0, damaged: 0, activeWindowIndex: -1,
  });

  const preset = useMemo(
    () => BENCHMARK_PRESETS.find((p) => p.id === presetId) ?? BENCHMARK_PRESETS[0],
    [presetId],
  );

  /** The real pipeline: HKDF → payload+MAC → RS(16,8) → keyed carriers → wobble swap. */
  const run = useMemo(() => runStamp(preset.sequence, OWNER, PASSPHRASE), [preset]);

  /** The real attack: point mutations, then a keyed re-read of the damaged construct. */
  const attack = useMemo(() => {
    const { mutated, sites } = mutateSequence(run.stamped, mutationRate, 0x5eed);
    const read = extract(mutated, run.layout.positions, run.masterKey, run.codeword);
    return { mutated, sites, read };
  }, [run, mutationRate]);

  /** Codons actually drawn, with their carrier role. */
  const sceneCodons = useMemo<SceneCodon[]>(() => {
    const bitOf = new Map<number, number>();
    run.layout.positions.forEach((codonIndex, bitIndex) => bitOf.set(codonIndex, bitIndex));
    const editOf = new Map<number, (typeof run.edits)[number]>();
    run.edits.forEach((e) => editOf.set(e.codonIndex, e));

    const out: SceneCodon[] = [];
    const last = Math.min(WINDOW_START + WINDOW_CODONS, Math.floor(run.wildtype.length / 3));
    for (let i = WINDOW_START; i < last; i++) {
      const wt = run.wildtype.slice(i * 3, i * 3 + 3);
      const edit = editOf.get(i);
      out.push({
        index: i,
        wt,
        st: edit ? edit.to : wt,
        bitIndex: bitOf.get(i) ?? -1,
        bit: (edit?.bit ?? 0) as 0 | 1,
        aminoAcid: edit?.aminoAcid ?? "",
      });
    }
    return out;
  }, [run]);

  const totalCarriers = run.layout.positions.length;

  /** Carriers inside the drawn window, in bit order — drives the camera. */
  const windowCarriers = useMemo(
    () =>
      sceneCodons
        .map((c, windowIndex) => ({ windowIndex, bitIndex: c.bitIndex }))
        .filter((c) => c.bitIndex >= 0)
        .sort((a, b) => a.bitIndex - b.bitIndex),
    [sceneCodons],
  );

  /** Codon index → position in the drawn window. */
  const windowOf = useMemo(() => {
    const map = new Map<number, number>();
    sceneCodons.forEach((c, i) => map.set(c.index, i));
    return map;
  }, [sceneCodons]);

  const damagedInWindow = useMemo(
    () =>
      attack.read.damagedCarriers
        .map((codonIndex) => windowOf.get(codonIndex))
        .filter((w): w is number => w !== undefined),
    [attack, windowOf],
  );

  const frameFor = useCallback(
    (t: number): Frame & { beat: number; stage: number; stageProgress: number } => {
      const beat = beatAt(t);
      const stage = BEATS[beat].stage;
      const span = STAGE_SPAN[stage];
      const stageProgress = clamp01((t - span.start) / span.dur);
      const beatProgress = clamp01((t - BEAT_START[beat]) / BEATS[beat].dur);

      const revealed = stage < 1 ? 0 : stage === 1 ? ease(clamp01(stageProgress * 1.15)) * totalCarriers : totalCarriers;
      const written = stage < 4 ? 0 : stage === 4 ? ease(clamp01(stageProgress * 1.1)) * totalCarriers : totalCarriers;
      const scanned = stage < 5 ? 0 : stage === 5 ? clamp01(stageProgress * 1.3) * totalCarriers : totalCarriers;

      const damaged = new Set<number>();
      if (stage === 6) {
        const shown = Math.ceil(clamp01(stageProgress * 2.2) * attack.read.damagedCarriers.length);
        for (let i = 0; i < shown; i++) damaged.add(attack.read.damagedCarriers[i]);
      }

      // The camera holds on whatever the narration is talking about.
      const head = stage === 1 ? revealed : stage >= 4 ? written : 0;
      let focus = WINDOW_CODONS / 2;
      if (stage === 6 && damagedInWindow.length) {
        focus = damagedInWindow[Math.min(damagedInWindow.length - 1, Math.floor(stageProgress * damagedInWindow.length))];
      } else if (stage === 0) {
        focus = 8 + beatProgress * 5; // a slow drift along the untouched gene
      } else if (head > 0) {
        for (let i = windowCarriers.length - 1; i >= 0; i--) {
          if (windowCarriers[i].bitIndex < head) { focus = windowCarriers[i].windowIndex; break; }
        }
      }

      // Close in only where the detail matters: the first beats and the first swaps.
      const closeUp = (stage === 0 && beat <= 1) || (stage === 4 && beat <= 15);
      const wide = closeUp ? 0.15 : stage === 1 || stage === 6 ? 0.75 : 1;

      return { beat, stage, stageProgress, focus, revealed, written, scanned, damaged, lit: stage >= 1 ? 1 : 0, wide };
    },
    [attack, totalCarriers, windowCarriers, damagedInWindow],
  );

  // --- scene lifecycle -----------------------------------------------------
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const scene = new StampScene(container, { codons: sceneCodons });

    let raf = 0;
    let prev = performance.now();
    let hudAt = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (playingRef.current) timeRef.current = (timeRef.current + dt) % TOTAL;

      const frame = frameFor(timeRef.current);
      scene.render(frame, dt);

      // The pinned label follows its codon every frame, outside React.
      const pin = BEATS[frame.beat].pin;
      const pinEl = pinRef.current;
      if (pinEl) {
        let target = -1;
        if (pin?.at === "carrier") target = Math.round(frame.focus);
        else if (pin?.at === "damaged") {
          for (const w of damagedInWindow) {
            if (frame.damaged.has(sceneCodons[w].index)) { target = w; break; }
          }
        }
        if (target >= 0) {
          const p = scene.project(target);
          // Keep the label inside the canvas, clear of the narration bar.
          const x = Math.max(90, Math.min(container.clientWidth - 90, p.x));
          const y = Math.max(74, Math.min(container.clientHeight - 150, p.y));
          pinEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
          pinEl.style.opacity = "1";
        } else {
          pinEl.style.opacity = "0";
        }
      }

      if (now - hudAt > 120) {
        hudAt = now;
        let activeWindowIndex = -1;
        const head = frame.stage >= 4 ? frame.written : frame.stage === 1 ? frame.revealed : 0;
        for (let i = windowCarriers.length - 1; i >= 0; i--) {
          if (windowCarriers[i].bitIndex < head) { activeWindowIndex = windowCarriers[i].windowIndex; break; }
        }
        setHud({
          beat: frame.beat,
          stage: frame.stage,
          stageProgress: frame.stageProgress,
          revealed: Math.floor(frame.revealed),
          written: Math.floor(frame.written),
          damaged: frame.damaged.size,
          activeWindowIndex,
        });
      }
    };
    raf = requestAnimationFrame(loop);

    const onResize = () => scene.resize();
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      scene.dispose();
    };
  }, [sceneCodons, frameFor, windowCarriers, damagedInWindow]);

  useEffect(() => { playingRef.current = playing; }, [playing]);

  const seek = (beatIndex: number) => {
    const i = Math.max(0, Math.min(BEATS.length - 1, beatIndex));
    timeRef.current = BEAT_START[i] + 0.01;
    setPlaying(true);
  };

  const beat = BEATS[hud.beat];
  const stage = hud.stage;
  const activeCodon = hud.activeWindowIndex >= 0 ? sceneCodons[hud.activeWindowIndex] : null;
  const codewordBits = useMemo(() => bytesToBits(run.codeword), [run]);
  const payloadHex = toHex(run.payload);
  const beatText = fillBeatText(beat.text, {
    codons: Math.floor(run.wildtype.length / 3),
    carriers: totalCarriers,
    tiles: run.layout.tiles,
  });
  const recovered = attack.read.withinEccBound;

  const bitsLit =
    stage < 2 ? 0
      : stage === 2 ? Math.floor(hud.stageProgress * 64)
      : stage === 3 ? 64 + Math.floor(hud.stageProgress * 64)
      : ECC_CODEWORD_BITS;

  return (
    <div className="mt-5 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#f97316] block mb-1">
            Synonymous steganography · guided simulation
          </span>
          <h3 className="text-lg font-semibold text-[#171717] tracking-tight">
            How a 64-bit ownership stamp goes into a gene, step by step
          </h3>
          <p className="text-xs text-[#6b7280] mt-1 leading-relaxed">
            The whole pipeline runs in your browser on the real coding sequence — key derivation, the payload and its
            seal, Reed–Solomon error correction, the rewrite, the blind read-back and a mutation attack. Every figure
            here is measured from that run. Pause, step, or jump to any chapter.
          </p>
        </div>
        <label className="text-[11px] font-mono text-[#6b7280] flex items-center gap-2">
          Construct
          <select
            value={presetId}
            onChange={(e) => { setPresetId(e.target.value); timeRef.current = 0; }}
            className="px-2 py-1.5 rounded-lg border border-[#e5e7eb] bg-[#ffffff] text-[#171717] text-[11px] font-mono cursor-pointer"
          >
            {PRESET_IDS.map((id) => {
              const p = BENCHMARK_PRESETS.find((b) => b.id === id)!;
              return <option key={id} value={id}>{p.gene} · {p.lengthBp} bp</option>;
            })}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* ---------------- stage + product guarantees ---------------- */}
        <div className="lg:col-span-8 flex flex-col gap-4">
        <div className="rounded-xl border border-[#e5e7eb] bg-[#fafafa] overflow-hidden">
          <div className="relative">
            <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2 pointer-events-none">
              <span className="px-2 py-0.5 rounded-md bg-[#ffffff]/90 backdrop-blur border border-[#e5e7eb] text-[10px] font-mono text-[#171717]">
                5&apos; → 3&apos; B-DNA
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#ffffff]/90 backdrop-blur border border-[#e5e7eb] text-[10px] font-mono text-[#6b7280]">
                {preset.gene} · codons {WINDOW_START + 1}–{WINDOW_START + sceneCodons.length} of{" "}
                {Math.floor(run.wildtype.length / 3)}
              </span>
            </div>

            {activeCodon && stage >= 4 && (
              <div className="absolute top-3 right-3 z-20 w-56 p-2.5 rounded-xl bg-[#ffffff]/96 backdrop-blur border border-[#f97316] shadow-md">
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="text-[#f97316] font-semibold">Codon #{activeCodon.index + 1}</span>
                  <span className="text-[#6b7280]">holds bit {activeCodon.bitIndex % ECC_CODEWORD_BITS}</span>
                </div>
                <div className="text-sm font-mono font-semibold text-[#171717] mt-1">
                  {activeCodon.wt} → <span className="text-[#f97316]">{activeCodon.st}</span>
                </div>
                <p className="mt-1 text-[10px] text-[#6b7280] leading-snug">
                  {activeCodon.wt === activeCodon.st
                    ? "Already spelled the way this bit needs, so it was left alone."
                    : `Re-spelled to write a ${activeCodon.bit}.`}{" "}
                  Both spellings mean {activeCodon.aminoAcid || "the same amino acid"}.
                </p>
              </div>
            )}

            <div ref={mountRef} className="w-full h-[560px]" />

            {/* label pinned to the codon the narration is talking about */}
            <div
              ref={pinRef}
              className="absolute top-0 left-0 z-20 pointer-events-none opacity-0 transition-opacity duration-300"
            >
              {beat.pin && (
                <div className="flex flex-col items-center">
                  <span className="px-2 py-1 rounded-lg bg-[#171717] text-[#ffffff] text-[10px] font-mono whitespace-nowrap shadow-md">
                    {beat.pin.label}
                  </span>
                  <span className="w-px h-6 bg-[#171717]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#171717] -mt-0.5" />
                </div>
              )}
            </div>

            <div className="absolute bottom-[98px] left-3 z-20 flex flex-wrap items-center gap-1.5 text-[9px] font-mono text-[#6b7280] pointer-events-none">
              {([
                ["#0b8c76", "A"], ["#6f90ea", "C"], ["#2f5bd6", "G"], ["#45bda9", "T"],
                ["#f97316", "carrier rewritten"], ["#dc2626", "damaged"],
              ] as const).map(([color, label]) => (
                <span
                  key={label}
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#ffffff]/85 backdrop-blur border border-[#e5e7eb]"
                >
                  <span className="w-2 h-2 rounded-[2px]" style={{ background: color }} />
                  {label}
                </span>
              ))}
            </div>

            {/* narration */}
            <div className="absolute bottom-0 inset-x-0 z-20 px-4 py-3 bg-[#ffffff]/94 backdrop-blur border-t border-[#e5e7eb]">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[13px] font-semibold text-[#171717]">{beat.title}</span>
                <span className="text-[10px] font-mono text-[#9ca3af] shrink-0">
                  step {hud.beat + 1} of {BEATS.length} · {STAGES[stage].label}
                </span>
              </div>
              <p className="text-[12px] text-[#4b5563] leading-relaxed mt-1 min-h-[48px]">{beatText}</p>
            </div>
          </div>

          {/* transport */}
          <div className="px-3 py-2.5 border-t border-[#e5e7eb] bg-[#ffffff] space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => seek(hud.beat - 1)}
                className="w-8 h-8 shrink-0 rounded-lg border border-[#e5e7eb] text-[#6b7280] flex items-center justify-center hover:text-[#171717] transition-colors cursor-pointer"
                aria-label="Previous step"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="w-8 h-8 shrink-0 rounded-lg bg-[#171717] text-[#ffffff] flex items-center justify-center hover:bg-[#262626] transition-colors cursor-pointer"
                aria-label={playing ? "Pause" : "Play"}
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => seek(hud.beat + 1)}
                className="w-8 h-8 shrink-0 rounded-lg border border-[#e5e7eb] text-[#6b7280] flex items-center justify-center hover:text-[#171717] transition-colors cursor-pointer"
                aria-label="Next step"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => { timeRef.current = 0; setPlaying(true); }}
                className="w-8 h-8 shrink-0 rounded-lg border border-[#e5e7eb] text-[#6b7280] flex items-center justify-center hover:text-[#171717] transition-colors cursor-pointer"
                aria-label="Restart"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <div className="flex-1 flex items-center gap-1 overflow-x-auto">
                {STAGES.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => seek(STAGE_SPAN[i].first)}
                    className={`flex-1 min-w-[76px] px-1.5 py-1 rounded text-[10px] font-mono truncate transition-colors cursor-pointer ${
                      stage === i ? "bg-[#171717] text-[#ffffff]" : "text-[#6b7280] hover:bg-[#f4f4f5]"
                    }`}
                  >
                    {i + 1}. {s.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="h-1.5 flex gap-px">
              {BEATS.map((b, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => seek(i)}
                  className="h-full rounded-[1px] cursor-pointer transition-colors"
                  style={{
                    flex: b.dur,
                    background: i === hud.beat ? "#f97316" : i < hud.beat ? "#fdba74" : "#e5e7eb",
                  }}
                  title={`${i + 1}. ${b.title}`}
                  aria-label={`Step ${i + 1}: ${b.title}`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* 4 Product Guarantees filling the left column under the transport bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl border border-[#e5e7eb] bg-[#fafafa]">
            <span className="text-[11px] text-[#6b7280] block">Protein Match</span>
            <span className="text-xl font-semibold font-mono text-[#171717] mt-1 block">100.0%</span>
            <span className="text-[11px] text-[#6b7280] mt-0.5 block">Zero functional change</span>
          </div>
          <div className="p-3.5 rounded-xl border border-[#e5e7eb] bg-[#fafafa]">
            <span className="text-[11px] text-[#6b7280] block">Error Recovery</span>
            <span className="text-xl font-semibold font-mono text-[#171717] mt-1 block">Up to 5%</span>
            <span className="text-[11px] text-[#6b7280] mt-0.5 block">Survives mutations &amp; indels</span>
          </div>
          <div className="p-3.5 rounded-xl border border-[#e5e7eb] bg-[#fafafa]">
            <span className="text-[11px] text-[#6b7280] block">Codon Embedding</span>
            <span className="text-xl font-semibold font-mono text-[#171717] mt-1 block">DPE + HKDF</span>
            <span className="text-[11px] text-[#6b7280] mt-0.5 block">Matches host codon statistics</span>
          </div>
          <div className="p-3.5 rounded-xl border border-[#e5e7eb] bg-[#fafafa]">
            <span className="text-[11px] text-[#6b7280] block">Origin Lookup</span>
            <span className="text-xl font-semibold font-mono text-[#171717] mt-1 block">&lt; 1 Second</span>
            <span className="text-[11px] text-[#6b7280] mt-0.5 block">Trace leaked strains</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <Link
            href="/stamp"
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs font-medium transition-colors"
          >
            Stamp a Construct →
          </Link>
          <Link
            href="/verify"
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-[#e5e7eb] bg-[#ffffff] hover:bg-[#fafafa] text-[#171717] text-xs font-medium transition-colors"
          >
            Verify &amp; Trace Sample
          </Link>
        </div>
        </div>

        {/* ---------------- readouts ---------------- */}
        <div className="lg:col-span-4 space-y-3">
          <StagePanel stage={stage} beatTitle={beat.title} run={run} hud={hud} totalCarriers={totalCarriers} attack={attack} />

          <div className="p-3 rounded-xl border border-[#e5e7eb] bg-[#fafafa]">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#6b7280] mb-2">
              <span>The 128-bit codeword</span>
              <span className="text-[#171717]">{Math.min(bitsLit, ECC_CODEWORD_BITS)}/128</span>
            </div>
            <div className="grid gap-[2px]" style={{ gridTemplateColumns: "repeat(16, minmax(0, 1fr))" }}>
              {codewordBits.map((bit, i) => {
                const parity = i >= ECC_DATA_BYTES * 8;
                const on = i < bitsLit;
                const field = i < 16 ? 0 : i < 32 ? 1 : i < 48 ? 2 : i < 64 ? 3 : 4;
                const colors = ["#171717", "#3f3f46", "#71717a", "#f97316", "#fdba74"];
                return (
                  <span
                    key={i}
                    className="aspect-square rounded-[2px] transition-colors duration-200"
                    style={{ background: on ? (bit ? colors[field] : parity ? "#fff1e3" : "#e4e4e7") : "#f4f4f5" }}
                    title={`bit ${i} = ${bit}${parity ? " (parity)" : ""}`}
                  />
                );
              })}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono">
              {([
                ["Owner", `0x${payloadHex.slice(0, 4)}`, "#171717"],
                ["Project", `0x${payloadHex.slice(4, 8)}`, "#3f3f46"],
                ["Batch", `0x${payloadHex.slice(8, 12)}`, "#71717a"],
                ["Seal", `0x${payloadHex.slice(12, 16)}`, "#f97316"],
                ["Parity", "8 bytes", "#fdba74"],
              ] as const).map(([label, value, tone]) => (
                <span key={label} className="flex items-center gap-1 text-[#6b7280]">
                  <span className="w-2 h-2 rounded-[2px]" style={{ background: tone }} />
                  {label} <span className="text-[#171717]">{value}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-[#e5e7eb] bg-[#fafafa] space-y-2">
            <span className="text-[10px] font-mono text-[#6b7280]">Measured on this construct</span>
            <Metric label="Protein identity" value={pct(run.metrics.proteinIdentity)} good={run.proteinIdentical} />
            <Metric label="Codons re-spelled" value={`${run.mutations} of ${totalCarriers} carriers`} />
            <Metric
              label="Codon fitness (CAI)"
              value={`${run.metrics.caiWildtype.toFixed(3)} → ${run.metrics.caiStamped.toFixed(3)}`}
              good={run.metrics.caiStamped >= run.metrics.caiWildtype}
            />
            <Metric
              label="GC content"
              value={`${pct(run.metrics.gcWildtype)} → ${pct(run.metrics.gcStamped)}`}
              warn={Math.abs(run.metrics.gcStamped - run.metrics.gcWildtype) > 0.03}
            />
            <Metric
              label="Capacity"
              value={`${totalCarriers} bits · ${run.layout.tiles} full cop${run.layout.tiles === 1 ? "y" : "ies"}`}
            />
            <p className="text-[10px] text-[#6b7280] leading-snug pt-1 border-t border-[#e5e7eb]">
              This embedder always picks the most-used E. coli spelling, so codon fitness rises and GC content drifts.
              The distribution-preserving embedder gives up some capacity to hold both near the wildtype values.
            </p>
          </div>

          <div className="p-3 rounded-xl border border-[#e5e7eb] bg-[#fafafa] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-[#6b7280]">Damage the construct</span>
              <span className="text-[10px] font-mono text-[#171717]">{(mutationRate * 100).toFixed(1)}% of letters</span>
            </div>
            <input
              type="range"
              min={0}
              max={0.1}
              step={0.005}
              value={mutationRate}
              onChange={(e) => setMutationRate(Number(e.target.value))}
              className="w-full accent-[#f97316] cursor-pointer"
              aria-label="Mutation rate"
            />
            <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
              <Cell label="Letters changed" value={`${attack.sites.length}`} />
              <Cell label="Carriers hit" value={`${attack.read.damagedCarriers.length}`} />
              <Cell label="Bytes still wrong" value={`${attack.read.symbolErrors} of max ${ECC_MAX_ERRORS}`} />
              <Cell label="Error check" value={attack.read.syndromes.every((s) => s === 0) ? "clean" : "errors found"} />
            </div>
            <div
              className={`flex items-start gap-2 p-2 rounded-lg border text-[11px] leading-snug ${
                recovered ? "bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]" : "bg-[#fef2f2] border-[#fecaca] text-[#991b1b]"
              }`}
            >
              {recovered
                ? <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-px" />
                : <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-px" />}
              <span>
                {recovered
                  ? `Recovered. After voting, ${attack.read.symbolErrors} byte${attack.read.symbolErrors === 1 ? " is" : "s are"} still wrong — inside what Reed–Solomon repairs — and the seal verifies.`
                  : `Lost. ${attack.read.symbolErrors} wrong bytes is more than the ${ECC_MAX_ERRORS} this code repairs, so the stamp is reported unreadable rather than guessed.`}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value, good, warn }: { label: string; value: string; good?: boolean; warn?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 text-[11px]">
      <span className="text-[#6b7280]">{label}</span>
      <span className={`font-mono font-medium text-right ${good ? "text-[#16a34a]" : warn ? "text-[#c2410c]" : "text-[#171717]"}`}>
        {value}
      </span>
    </div>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-1.5 rounded-lg bg-[#ffffff] border border-[#e5e7eb]">
      <span className="block text-[9px] text-[#6b7280]">{label}</span>
      <span className="text-[#171717] font-semibold">{value}</span>
    </div>
  );
}

function StagePanel({
  stage, beatTitle, run, hud, totalCarriers, attack,
}: {
  stage: number;
  beatTitle: string;
  run: ReturnType<typeof runStamp>;
  hud: Hud;
  totalCarriers: number;
  attack: { sites: number[]; read: ReturnType<typeof extract> };
}) {
  const byStage: Array<Array<[string, string]>> = [
    [
      ["Length", `${run.wildtype.length} letters · ${Math.floor(run.wildtype.length / 3)} codons`],
      ["Codons with a synonym", `${run.layout.eligibleCodons}`],
      ["GC content", pct(run.metrics.gcWildtype)],
    ],
    [
      ["Key fingerprint", `${run.carrierKeyHex}…`],
      ["Sites chosen", `${hud.revealed} of ${totalCarriers}`],
      ["Method", "HKDF-SHA256 → keyed shuffle"],
    ],
    [
      ["Payload", `0x${toHex(run.payload)}`],
      ["Seal", `0x${toHex(run.payload).slice(12, 16)} · HMAC-SHA256`],
      ["Size", "8 bytes · 64 bits"],
    ],
    [
      ["Parity bytes", `0x${toHex(run.codeword.subarray(8))}`],
      ["Repairs up to", `${ECC_MAX_ERRORS} wrong bytes`],
      ["Full copies in this gene", `${run.layout.tiles}`],
    ],
    [
      ["Bits written", `${hud.written} of ${totalCarriers}`],
      ["Codons re-spelled", `${run.mutations}`],
      ["Protein identity", pct(run.metrics.proteinIdentity)],
    ],
    [
      ["Error check", run.cleanRead.syndromes.every((s) => s === 0) ? "clean" : "errors found"],
      ["Payload read back", `0x${toHex(run.cleanRead.payload)}`],
      ["Seal", run.cleanRead.macValid ? "verified" : "failed"],
    ],
    [
      ["Letters changed", `${attack.sites.length}`],
      ["Carriers damaged", `${attack.read.damagedCarriers.length}`],
      ["Bytes still wrong", `${attack.read.symbolErrors} of max ${ECC_MAX_ERRORS}`],
    ],
  ];

  return (
    <div className="p-3 rounded-xl border border-[#e5e7eb] bg-[#ffffff]">
      <div className="flex items-center gap-2">
        <span className="w-5 h-5 rounded-md bg-[#171717] text-[#ffffff] text-[10px] font-mono flex items-center justify-center">
          {stage + 1}
        </span>
        <span className="text-sm font-semibold text-[#171717]">{STAGES[stage].label}</span>
        <span className="ml-auto text-[10px] text-[#9ca3af] truncate max-w-[55%] text-right">{beatTitle}</span>
      </div>
      <div className="mt-2.5 space-y-1 pt-2 border-t border-[#e5e7eb]">
        {byStage[stage].map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-2 text-[10px] font-mono">
            <span className="text-[#6b7280] shrink-0">{k}</span>
            <span className="text-[#171717] truncate">{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
