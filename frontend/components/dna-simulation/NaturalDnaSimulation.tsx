"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, FileUp, Info, Pause, Play, RotateCcw, X } from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";
import {
  BASE_CHARS,
  PROFILES,
  basesToString,
  dinucFreq,
  dnaToFile,
  expectedDinuc,
  fileToDna,
  measure,
  naiveDna,
  type Metrics,
  type Profile,
  type Step,
} from "@/lib/naturalDna";
import type { DnaScene, Frame, SimData } from "./dnaScene";
import { BASE_HEX, STAGE_DUR, STAGE_START, TOTAL } from "./dnaScene";

const MAX_BYTES = 200_000;
const SAMPLE_TEXT = new TextEncoder().encode(
  (
    "Two strands wind around each other, and every rung is a pair: adenine with thymine, guanine with cytosine. " +
    "The order of the letters is the message, and a cell reads it three letters at a time. " +
    "This paragraph is an ordinary text file, and the simulation turns its bytes into letters a genome could plausibly contain. "
  ).repeat(6),
);
const SAMPLE_BIN = Uint8Array.from({ length: 1500 }, (_, i) => ((i * 7) ^ (i >> 3) ^ (i % 251)) & 255);

const hex = (v: number) => v.toString(16).toUpperCase().padStart(2, "0");
const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;

interface Built {
  data: SimData;
  profile: Profile;
  nBytes: number;
  nBases: number;
  nat: Metrics;
  naive: Metrics;
  roundTrip: boolean;
  wrongKey: "rejected" | "garbage" | "same";
  firstHex: string;
  firstWhiteHex: string;
  entropy: number;
  seqHead: string;
}

function build(bytes: Uint8Array, key: string, profile: Profile): Built {
  const { bases, steps, packed, model } = fileToDna(bytes, key, profile);
  const back = dnaToFile(bases, key, profile);
  const roundTrip = back.length === bytes.length && back.every((v, i) => v === bytes[i]);
  let wrongKey: Built["wrongKey"] = "rejected";
  try {
    const w = dnaToFile(bases, key + "x", profile);
    wrongKey = w.length === bytes.length && w.every((v, i) => v === bytes[i]) ? "same" : "garbage";
  } catch {
    wrongKey = "rejected";
  }
  const naiveB = naiveDna(bytes);
  const pad = (a: Uint8Array) => {
    const o = new Uint8Array(128);
    o.set(a.subarray(0, 128));
    return o;
  };
  return {
    data: {
      bases,
      steps,
      orig: pad(bytes),
      white: pad(packed.subarray(5)),
      expDi: expectedDinuc(model),
      natDi: dinucFreq(bases),
      naiveDi: dinucFreq(naiveB),
    },
    profile,
    nBytes: bytes.length,
    nBases: bases.length,
    nat: measure(bases, model),
    naive: measure(naiveB, model),
    roundTrip,
    wrongKey,
    firstHex: [...bytes.subarray(0, 6)].map(hex).join(" "),
    firstWhiteHex: [...packed.subarray(5, 11)].map(hex).join(" "),
    entropy: model.entropy,
    seqHead: basesToString(bases, 0, 36),
  };
}

interface Copy {
  short: string;
  title: string;
  body: string;
  values: [string, string][];
}

function stageCopy(b: Built, name: string, key: string, sha: string): Copy[] {
  const p = b.profile;
  const cg = b.data.expDi[6] * 16;
  return [
    {
      short: "File",
      title: "A file is just a list of bytes",
      body: "Every bar is one of the first 128 bytes of your file, and its height is the byte's value from 0 to 255. Real files are not random: text keeps to a narrow band of values, so the skyline is clustered.",
      values: [
        ["File", name],
        ["Size", `${b.nBytes.toLocaleString()} bytes`],
        ["First bytes", b.firstHex],
      ],
    },
    {
      short: "Whiten",
      title: "Make the bytes look random",
      body: "A natural-looking sequence needs random-looking input. A keystream derived from the passphrase is XORed into every byte, and the bars spread over the full range. The same passphrase undoes it. This is whitening, not encryption.",
      values: [
        ["Passphrase", key || "(empty)"],
        ["Before", b.firstHex],
        ["After", b.firstWhiteHex],
      ],
    },
    {
      short: "Genome",
      title: "Pick a genome to imitate",
      body: `The profile is a Markov model: the chance of the next base depends on the five before it. Each bar is a two-base pair. Against random DNA (the grey plane), ${p.name} is ${cg < 0.6 ? "short of CG, the CpG depletion every vertebrate genome shows" : "close to random for CG"}, and it never repeats one base more than five times.`,
      values: [
        ["Profile", p.name],
        ["Target GC", pct(p.gc, 1)],
        ["CG vs random", `${cg.toFixed(2)}×`],
        ["Information", `${b.entropy.toFixed(2)} bits per base`],
      ],
    },
    {
      short: "Draw",
      title: "Let the file choose each base",
      body: "The wheel splits into arcs sized by the model's probability for the next base, given the last five. The needle lands where the next 12 bits of your whitened file point, and that arc's base joins the strand. Rare outcomes use more bits of the file. After the first six, the same draw repeats for every base.",
      values: [
        ["Bases drawn", b.nBases.toLocaleString()],
        ["Bases per byte", (b.nBases / Math.max(1, b.nBytes)).toFixed(2)],
        ["Strand starts", b.seqHead.slice(0, 24) + "…"],
      ],
    },
    {
      short: "Pair",
      title: "Add the complementary strand",
      body: "A real molecule is double-stranded. Each base on the new strand is forced: A takes T, T takes A, G takes C, C takes G. A and T share two hydrogen bonds and G and C three, which is why GC-rich DNA is harder to melt.",
      values: [
        ["Base pairs", b.nBases.toLocaleString()],
        ["A–T bonds", "2 hydrogen bonds"],
        ["G–C bonds", "3 hydrogen bonds"],
      ],
    },
    {
      short: "Audit",
      title: "Check it against the genome",
      body: "The left grid is the encoded sequence's own two-base counts, matching the profile's outline. The right grid is the naive 2-bit mapping on the same file: it ignores biology, so the counts bear no resemblance to a genome.",
      values: [],
    },
    {
      short: "Read back",
      title: "Read it back, byte for byte",
      body: "Decoding runs the same wheel in reverse: the bases are fed back, the arithmetic recovers the whitened bytes, and the keystream removes the whitening. The skyline rebuilds to exactly the original.",
      values: [
        ["Round trip", b.roundTrip ? "identical" : "MISMATCH"],
        ["SHA-256 of file", sha ? `${sha.slice(0, 16)}…` : "computing…"],
        ["Wrong passphrase", b.wrongKey === "rejected" ? "rejected" : b.wrongKey === "garbage" ? "gives garbage" : "same file"],
      ],
    },
  ];
}

async function sha256(bytes: Uint8Array) {
  const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(d)].map(hex).join("");
}

export function NaturalDnaSimulation({ embedded = false }: { embedded?: boolean } = {}) {
  const [bytes, setBytes] = useState<Uint8Array>(SAMPLE_TEXT);
  const [name, setName] = useState("sample.txt");
  const [key, setKey] = useState("helix");
  const [profileId, setProfileId] = useState("human");
  const [note, setNote] = useState("");
  const [sha, setSha] = useState("");
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [t, setT] = useState(0);
  const [failed, setFailed] = useState(false);
  const [frame, setFrame] = useState<{ stage: number; k: number; step: Step | null }>({ stage: 0, k: -1, step: null });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<DnaScene | null>(null);
  const tRef = useRef(0);
  const dirty = useRef(true);
  const playRef = useRef(true);
  const speedRef = useRef(1);
  const fileRef = useRef<HTMLInputElement>(null);
  const pendingT = useRef<number | null>(null);

  const profile = PROFILES.find((p) => p.id === profileId) ?? PROFILES[0];
  const built = useMemo(() => {
    try {
      return build(bytes, key, profile);
    } catch {
      return null;
    }
  }, [bytes, key, profile]);

  useEffect(() => {
    playRef.current = playing;
  }, [playing]);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    setSha("");
    sha256(bytes).then(setSha).catch(() => setSha(""));
  }, [bytes]);

  // restart the show whenever the inputs change
  useEffect(() => {
    if (!built) return;
    sceneRef.current?.setData(built.data);
    tRef.current = pendingT.current ?? 0;
    pendingT.current = null;
    setT(tRef.current);
    dirty.current = true;
  }, [built]);

  // scene + loop
  useEffect(() => {
    let alive = true;
    let raf = 0;
    let last = performance.now();
    let lastUi = 0;
    let key0 = "";
    let cleanup = () => {};
    const q = new URLSearchParams(embedded ? "" : location.search);
    const t0 = Number(q.get("t"));
    if (t0 > 0) {
      tRef.current = Math.min(TOTAL - 1e-3, t0);
      pendingT.current = tRef.current;
    }
    if (q.get("paused") === "1" || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPlaying(false);
      playRef.current = false;
    }
    (async () => {
      const mod = await import("./dnaScene");
      if (!alive || !canvasRef.current || !labelsRef.current || !wrapRef.current) return;
      let scene: DnaScene;
      try {
        scene = new mod.DnaScene(canvasRef.current, labelsRef.current);
      } catch {
        setFailed(true);
        return;
      }
      sceneRef.current = scene;
      const fit = () => {
        // ResizeObserver can fire once more after React detaches the node on unmount.
        const el = wrapRef.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        scene.size(Math.max(1, r.width), Math.max(1, r.height));
        dirty.current = true;
      };
      fit();
      const ro = new ResizeObserver(fit);
      ro.observe(wrapRef.current);
      if (builtRef.current) scene.setData(builtRef.current.data);
      const loop = (now: number) => {
        if (!alive) return;
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        if (playRef.current) {
          tRef.current = Math.min(TOTAL - 1e-3, tRef.current + dt * speedRef.current);
          dirty.current = true;
          if (tRef.current >= TOTAL - 1e-3) {
            playRef.current = false;
            setPlaying(false);
          }
        }
        if (dirty.current && builtRef.current) {
          dirty.current = false;
          const f: Frame = scene.render(tRef.current);
          const k = f.step ? f.step.i : -1;
          const kk = `${f.stage}|${k}`;
          if (kk !== key0) {
            key0 = kk;
            setFrame({ stage: f.stage, k, step: f.step });
          }
          if (now - lastUi > 120) {
            lastUi = now;
            setT(tRef.current);
          }
        }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      cleanup = () => {
        ro.disconnect();
        scene.dispose();
        sceneRef.current = null;
      };
    })();
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cleanup();
    };
  }, []);

  const builtRef = useRef(built);
  useEffect(() => {
    builtRef.current = built;
  }, [built]);

  const seek = useCallback((time: number) => {
    tRef.current = Math.max(0, Math.min(TOTAL - 1e-3, time));
    setT(tRef.current);
    dirty.current = true;
  }, []);

  const goStage = useCallback(
    (i: number) => {
      const s = Math.max(0, Math.min(STAGE_DUR.length - 1, i));
      seek(STAGE_START[s] + 0.05);
    },
    [seek],
  );

  const stage = frame.stage;
  const togglePlay = () => {
    if (tRef.current >= TOTAL - 0.05) {
      seek(0);
      setPlaying(true);
      return;
    }
    setPlaying((p) => !p);
  };

  useEffect(() => {
    if (embedded) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, select, textarea")) return;
      if (e.key === "ArrowRight") goStage(frame.stage + 1);
      else if (e.key === "ArrowLeft") goStage(frame.stage - 1);
      else if (e.key === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [embedded, goStage, frame.stage]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const buf = new Uint8Array(await f.arrayBuffer());
    if (buf.length === 0) {
      setNote("That file is empty. Choose one with some content.");
      return;
    }
    setNote(buf.length > MAX_BYTES ? `Using the first ${MAX_BYTES.toLocaleString()} bytes of ${buf.length.toLocaleString()}.` : "");
    setBytes(buf.length > MAX_BYTES ? buf.slice(0, MAX_BYTES) : buf);
    setName(f.name);
    setPlaying(true);
  };

  const copy = built ? stageCopy(built, name, key, sha) : null;
  const cur = copy?.[stage];
  const atEnd = t >= TOTAL - 0.1;

  return (
    <div
      className={
        embedded
          ? "dna-root flex flex-col overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white text-left text-[#171717] lg:h-[700px]"
          : "dna-root flex min-h-dvh flex-col bg-white text-[#171717] lg:h-dvh lg:overflow-hidden"
      }
    >
      {!embedded && (
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#ececec] px-4 sm:px-6">
        <Link href="/" className="inline-flex items-center gap-2.5 rounded-md select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f97316]">
          <AppLogo size="md" showText={false} />
          <span className="text-[17px] font-semibold leading-none tracking-[-0.03em]">HelixSign</span>
        </Link>
        <nav className="flex items-center gap-5 text-[14px] font-medium text-[#6b7280]">
          <Link href="/simulation" className="transition-colors hover:text-[#171717]">Signature pipeline</Link>
          <Link href="/docs" className="transition-colors hover:text-[#171717]">Docs</Link>
        </nav>
      </header>
      )}

      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-[#ececec] bg-[#fafaf9] px-4 py-2.5 sm:px-6">
        <input ref={fileRef} type="file" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Choose a file to encode" />
        <button type="button" onClick={() => fileRef.current?.click()} className="dna-btn inline-flex items-center gap-2">
          <FileUp className="h-4 w-4" aria-hidden="true" />
          Choose a file
        </button>
        <label className="flex items-center gap-2 text-[13px] text-[#57534e]">
          Sample
          <select
            className="dna-field"
            value=""
            onChange={(e) => {
              if (e.target.value === "text") { setBytes(SAMPLE_TEXT); setName("sample.txt"); setNote(""); }
              if (e.target.value === "bin") { setBytes(SAMPLE_BIN); setName("sample.bin"); setNote(""); }
              setPlaying(true);
            }}
          >
            <option value="">{name}</option>
            <option value="text">Text paragraph</option>
            <option value="bin">Binary pattern</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-[13px] text-[#57534e]">
          Genome
          <select className="dna-field" value={profileId} onChange={(e) => { setProfileId(e.target.value); setPlaying(true); }}>
            {PROFILES.map((p) => (
              <option key={p.id} value={p.id}>{p.name}, GC {Math.round(p.gc * 100)}%</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-[13px] text-[#57534e]">
          Passphrase
          <input className="dna-field w-32" value={key} onChange={(e) => setKey(e.target.value)} spellCheck={false} aria-label="Passphrase" />
        </label>
        {note && <p className="text-[13px] text-[#b45309]">{note}</p>}
      </div>

      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section className="relative flex min-h-0 min-w-0 flex-col lg:flex-1" aria-label="3D view of a file becoming DNA">
          <div ref={wrapRef} className="relative h-[58vh] min-h-[340px] overflow-hidden lg:h-auto lg:min-h-0 lg:flex-1">
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
            <div ref={labelsRef} className="pointer-events-none absolute inset-0" aria-hidden="true" />
            {failed && (
              <p className="absolute inset-0 flex items-center justify-center px-8 text-center text-[15px] text-[#6b7280]">
                The 3D view needs WebGL, which this browser has turned off. The stages and numbers beside it still describe every step.
              </p>
            )}
            <div className="pointer-events-none absolute left-4 top-4 sm:left-6 sm:top-5">
              {embedded ? (
                <p className="text-[15px] font-semibold tracking-[-0.01em]">How a file becomes natural DNA</p>
              ) : (
                <h1 className="text-[15px] font-semibold tracking-[-0.01em]">How a file becomes natural DNA</h1>
              )}
              <p className="mt-0.5 text-[13px] text-[#6b7280]">Computed live from your file, not pre-recorded</p>
            </div>
            <ul className="pointer-events-none absolute bottom-3 left-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#57534e] sm:left-6" aria-label="Legend">
              {BASE_CHARS.map((c, i) => (
                <li key={c} className="flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: BASE_HEX[i] }} />
                  {c}
                </li>
              ))}
              <li className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#f97316]" />
                active
              </li>
            </ul>
          </div>

          <div className="shrink-0 border-t border-[#ececec] bg-white px-3 py-3 sm:px-5">
            <div className="flex items-center gap-2 sm:gap-3">
              <button type="button" onClick={() => goStage(stage - 1)} disabled={stage === 0 && t < 1} aria-label="Previous stage" className="dna-round">
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={togglePlay} aria-label={playing ? "Pause" : atEnd ? "Replay" : "Play"} className="dna-round dna-round--primary">
                {playing ? <Pause className="h-4 w-4" aria-hidden="true" /> : atEnd ? <RotateCcw className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
              </button>
              <button type="button" onClick={() => goStage(stage + 1)} disabled={stage >= STAGE_DUR.length - 1} aria-label="Next stage" className="dna-round">
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <ol className="ml-1 flex min-w-0 flex-1 gap-1" aria-label="Stages">
                {copy?.map((s, i) => {
                  const fill = clamp01((t - STAGE_START[i]) / STAGE_DUR[i]);
                  return (
                    <li key={s.short} className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => goStage(i)}
                        aria-current={i === stage ? "step" : undefined}
                        aria-label={`Stage ${i + 1}: ${s.title}`}
                        className="group flex w-full flex-col gap-1.5 rounded-md px-1 py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f97316]"
                      >
                        <span className="relative block h-[3px] w-full overflow-hidden rounded-full bg-[#ececec]">
                          <span className="absolute inset-y-0 left-0 rounded-full bg-[#f97316]" style={{ width: `${fill * 100}%` }} />
                        </span>
                        <span className={`hidden truncate text-[12px] font-medium tabular-nums xl:block ${i === stage ? "text-[#171717]" : "text-[#9ca3af] group-hover:text-[#525252]"}`}>
                          {i + 1}. {s.short}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
              <label className="flex items-center gap-1.5 text-[12px] text-[#6b7280]">
                <span className="sr-only">Speed</span>
                <select className="dna-field" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Playback speed">
                  <option value={0.5}>0.5×</option>
                  <option value={1}>1×</option>
                  <option value={2}>2×</option>
                </select>
              </label>
            </div>
          </div>
        </section>

        <aside className="shrink-0 border-t border-[#ececec] lg:w-[420px] lg:overflow-y-auto lg:border-l lg:border-t-0">
          <div className="px-5 py-6 sm:px-7 lg:py-8" aria-live="polite">
            {!built || !cur ? (
              <p className="text-[15px] text-[#525252]">This file could not be encoded. Try another.</p>
            ) : (
              <>
                <p className="text-[13px] font-medium tabular-nums text-[#9ca3af]">Stage {stage + 1} of {STAGE_DUR.length}</p>
                <h2 key={stage} className="dna-enter mt-2 text-[26px] font-semibold leading-[1.15] tracking-[-0.025em] text-balance">{cur.title}</h2>
                <p key={`b${stage}`} className="dna-enter mt-3 max-w-[60ch] text-[15px] leading-[1.65] text-[#525252]">{cur.body}</p>

                {stage === 1 && <WhitenCard built={built} passphrase={key} />}
                {stage === 2 && <GenomeMarkovCard built={built} />}
                {stage === 3 && <DrawCard step={frame.step} built={built} />}
                {stage === 5 && <AuditTable built={built} />}

                {cur.values.length > 0 && (
                  <dl key={`v${stage}`} className="dna-enter mt-6 border-t border-[#ececec]">
                    {cur.values.map(([k, v]) => (
                      <div key={k} className="flex items-baseline justify-between gap-4 border-b border-[#ececec] py-2.5">
                        <dt className="text-[13px] text-[#6b7280]">{k}</dt>
                        <dd className="break-all text-right font-mono text-[13px] font-medium tabular-nums text-[#171717]">{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}

                <div className="mt-6 flex items-center gap-3">
                  <button type="button" onClick={() => goStage(stage - 1)} disabled={stage === 0} className="dna-btn">Back</button>
                  <button type="button" onClick={() => goStage(stage + 1)} disabled={stage >= STAGE_DUR.length - 1} className="dna-btn dna-btn--primary">
                    {stage >= STAGE_DUR.length - 1 ? "Done" : `Next: ${copy![stage + 1].short}`}
                  </button>
                </div>

                <p className="mt-8 text-[12px] leading-[1.6] text-[#9ca3af]">
                  Genome profiles are synthetic: built from published GC content and CpG depletion, not trained on a sequenced genome. The 3D view draws the first {Math.min(240, built.nBases)} bases.
                  Space plays or pauses, arrow keys change stage.
                </p>
              </>
            )}
          </div>
        </aside>
      </main>

      <style>{CSS}</style>
    </div>
  );
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

const bin8 = (v: number) => v.toString(2).padStart(8, "0");
const asciiChar = (v: number) => (v >= 32 && v <= 126 ? `'${String.fromCharCode(v)}'` : "·");

function GenomeMarkovCard({ built }: { built: Built }) {
  const [open, setOpen] = useState(false);
  const p = built.profile;
  const cg = built.data.expDi[6] * 16;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <div className="mt-5 rounded-lg border border-[#ececec] bg-[#fafafa] p-3.5 text-[12px]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6b7280]">
            Order-5 Markov Chain (1,024 contexts)
          </span>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1 rounded-md border border-[#f97316]/40 bg-[#fff7ed] px-2 py-0.5 text-[11px] font-medium text-[#c2410c] hover:bg-[#ffedd5] transition-colors cursor-pointer"
          >
            <Info className="w-3 h-3" />
            Why 5 &amp; what&apos;s Markov?
          </button>
        </div>
        <p className="mt-1.5 text-[12px] text-[#525252] leading-relaxed">
          <span className="font-mono text-[#171717]">P(next | last 5 bases)</span> captures{" "}
          <span className="font-mono text-[#171717]">{p.name}</span> GC ({pct(p.gc, 1)}), CpG ({cg.toFixed(2)}×), and caps homopolymers at 5.
        </p>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Why order 5 and what is a Markov model"
        >
          <div
            className="w-full max-w-2xl rounded-xl border border-[#e5e7eb] bg-white p-6 shadow-xl text-[#171717]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#ececec] pb-3">
              <div>
                <h3 className="text-[17px] font-semibold">Why Order 5 &amp; What Is a Markov Model?</h3>
                <p className="mt-1 text-[13px] text-[#525252]">
                  Active profile: <span className="font-medium text-[#171717]">{p.name}</span> ({p.note})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close popup"
                className="rounded-md p-1 text-[#6b7280] hover:bg-[#f5f5f5] hover:text-[#171717] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-[13px] leading-relaxed text-[#525252]">
              <div className="rounded-lg border border-[#ececec] bg-[#fafafa] p-3.5">
                <p className="font-semibold text-[#171717]">1. What is a Markov model?</p>
                <p className="mt-1">
                  A Markov chain predicts the next symbol using <strong>only a fixed window of recent history</strong> rather than the entire file. Here, the probability of the next base (<span className="font-mono text-[#171717]">A, C, G, T</span>) depends on the last 5 bases:
                </p>
                <p className="mt-2 rounded bg-white border border-[#e5e7eb] px-3 py-1.5 font-mono text-[12px] text-[#171717]">
                  P(b₆ | b₁ b₂ b₃ b₄ b₅)  →  e.g. P(C | A T G C G)
                </p>
                <p className="mt-1.5 text-[12px] text-[#6b7280]">
                  Because both the encoder (Stage 4) and decoder (Stage 7) track the same 5-base window, they compute identical probabilities at every step.
                </p>
              </div>

              <div className="rounded-lg border border-[#fed7aa] bg-[#fff7ed] p-3.5">
                <p className="font-semibold text-[#c2410c]">2. Why specifically 5 bases (Order = 5)?</p>
                <ul className="mt-1.5 space-y-1.5 list-disc pl-4">
                  <li>
                    <strong>Hard homopolymer safety (MAX_RUN = 5):</strong> DNA synthesis and Nanopore sequencing fail or insert/delete bases on runs of 6+ identical bases (<span className="font-mono text-[#171717]">AAAAAA</span>). A 5-base memory lets the model see 5 identical bases in a row and set <span className="font-mono text-[#171717]">P(A | AAAAA) = 0</span>, making 6-base runs impossible.
                  </li>
                  <li>
                    <strong>Fast, compact table (4⁵ = 1,024 states):</strong> 5 bases give 1,024 contexts—small enough to build and invert instantaneously in your browser (Order 6 = 4,096; Order 10 = 1,048,576), while still modeling GC% ({pct(p.gc, 1)}), CpG depletion ({cg.toFixed(2)}×), TpA depletion, and AA/TT tracts.
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button type="button" onClick={() => setOpen(false)} className="dna-btn dna-btn--primary">
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function WhitenCard({ built, passphrase }: { built: Built; passphrase: string }) {
  const [open, setOpen] = useState(false);
  const count = Math.min(4, built.nBytes);
  const rows = Array.from({ length: count }, (_, i) => {
    const orig = built.data.orig[i] ?? 0;
    const white = built.data.white[i] ?? 0;
    const keyByte = orig ^ white;
    return { i, orig, keyByte, white };
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <div className="mt-5 rounded-lg border border-[#ececec] bg-[#fafafa] p-3.5 text-[12px]">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6b7280]">
            Live XOR: File ⊕ Keystream = Whitened
          </span>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1 rounded-md border border-[#f97316]/40 bg-[#fff7ed] px-2 py-0.5 text-[11px] font-medium text-[#c2410c] hover:bg-[#ffedd5] transition-colors cursor-pointer"
          >
            <Info className="w-3 h-3" />
            How XOR works
          </button>
        </div>
        <div className="space-y-1 font-mono text-[11.5px] tabular-nums">
          {rows.slice(0, 3).map((r) => (
            <div key={r.i} className="flex items-center justify-between gap-2 text-[#525252]">
              <span>
                <span className="text-[#171717]">0x{hex(r.orig)}</span>{" "}
                <span className="text-[#9ca3af]">({asciiChar(r.orig)})</span>
              </span>
              <span className="text-[#9ca3af]">⊕</span>
              <span>0x{hex(r.keyByte)}</span>
              <span className="text-[#9ca3af]">→</span>
              <span className="font-semibold text-[#f97316]">0x{hex(r.white)}</span>
            </div>
          ))}
        </div>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="How XOR whitening works"
        >
          <div
            className="w-full max-w-2xl rounded-xl border border-[#e5e7eb] bg-white p-6 shadow-xl text-[#171717]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#ececec] pb-3">
              <div>
                <h3 className="text-[17px] font-semibold">How XOR (⊕) Whitening Works</h3>
                <p className="mt-1 text-[13px] text-[#525252]">
                  Passphrase <span className="font-mono text-[#171717]">&quot;{passphrase || "(empty)"}&quot;</span>{" "}
                  generates a pseudo-random keystream byte for each position.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close popup"
                className="rounded-md p-1 text-[#6b7280] hover:bg-[#f5f5f5] hover:text-[#171717] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px]">
              <div className="rounded-lg border border-[#ececec] bg-[#fafafa] p-3">
                <p className="font-medium text-[#171717]">Bit-by-Bit Rule</p>
                <p className="mt-1 text-[#525252] leading-relaxed">
                  Compare each of the 8 bits: <strong>same bits → 0</strong>,{" "}
                  <strong>different bits → 1</strong>.
                </p>
                <div className="mt-2 grid grid-cols-4 gap-1 text-center font-mono text-[11px]">
                  <span className="rounded bg-white border border-[#e5e7eb] py-1">0⊕0=0</span>
                  <span className="rounded bg-white border border-[#e5e7eb] py-1">0⊕1=1</span>
                  <span className="rounded bg-white border border-[#e5e7eb] py-1">1⊕0=1</span>
                  <span className="rounded bg-white border border-[#e5e7eb] py-1">1⊕1=0</span>
                </div>
              </div>
              <div className="rounded-lg border border-[#fed7aa] bg-[#fff7ed] p-3">
                <p className="font-medium text-[#c2410c]">Why It&apos;s Reversible</p>
                <p className="mt-1 text-[#525252] leading-relaxed">
                  XORing the same keystream byte a second time cancels itself out:
                </p>
                <p className="mt-2 font-mono text-[12px] text-[#171717]">
                  (Byte ⊕ Key) ⊕ Key = Byte
                </p>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left border-collapse font-mono text-[11.5px] tabular-nums">
                <thead>
                  <tr className="border-b border-[#e5e7eb] text-[#6b7280] text-[10.5px] uppercase">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 px-2">Original Byte</th>
                    <th className="py-2 px-2">⊕ Keystream</th>
                    <th className="py-2 px-2">= Whitened</th>
                    <th className="py-2 pl-2">⊕ Key = Back</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.i} className="border-b border-[#f3f4f6]">
                      <td className="py-2 pr-2 text-[#9ca3af]">{r.i}</td>
                      <td className="py-2 px-2">
                        <div>0x{hex(r.orig)} ({asciiChar(r.orig)})</div>
                        <div className="text-[10.5px] text-[#6b7280]">{bin8(r.orig)}</div>
                      </td>
                      <td className="py-2 px-2">
                        <div>0x{hex(r.keyByte)}</div>
                        <div className="text-[10.5px] text-[#6b7280]">{bin8(r.keyByte)}</div>
                      </td>
                      <td className="py-2 px-2 text-[#f97316] font-semibold">
                        <div>0x{hex(r.white)}</div>
                        <div className="text-[10.5px] font-normal">{bin8(r.white)}</div>
                      </td>
                      <td className="py-2 pl-2 text-[#171717]">
                        <div>0x{hex(r.white ^ r.keyByte)} ({asciiChar(r.white ^ r.keyByte)})</div>
                        <div className="text-[10.5px] text-[#6b7280]">{bin8(r.white ^ r.keyByte)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex justify-end">
              <button type="button" onClick={() => setOpen(false)} className="dna-btn dna-btn--primary">
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function DrawCard({ step, built }: { step: Step | null; built: Built }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const activeStep = step ?? built.data.steps[0] ?? null;
  const slots = activeStep
    ? activeStep.probs.map((p) => Math.max(1, Math.round(p * 4096)))
    : [1024, 1024, 1024, 1024];
  let cum = 0;
  const ranges = slots.map((s) => {
    const start = cum;
    cum += s;
    return { start, end: cum, width: s };
  });

  return (
    <>
      <div className="mt-6 rounded-xl border border-[#ececec] p-4">
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#f3f4f6]">
          <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6b7280]">
            rANS Probability Wheel
          </span>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1 rounded-md border border-[#f97316]/40 bg-[#fff7ed] px-2 py-0.5 text-[11px] font-medium text-[#c2410c] hover:bg-[#ffedd5] transition-colors cursor-pointer"
          >
            <Info className="w-3 h-3" />
            Probability &amp; Math
          </button>
        </div>
        {step ? (
          <>
            <dl>
              <Row k="Base" v={`#${step.i + 1}`} />
              <Row k="After" v={step.ctx ? `…${step.ctx}` : "(start)"} />
              <Row k="Needle (12 bits)" v={`${step.slot} of 4096`} />
              <Row k="Landed on" v={`${BASE_CHARS[step.base]}, p = ${pct(step.probs[step.base])}`} />
              <Row k="File bits spent" v={`${step.bitsUsed.toFixed(2)} (−log₂ p)`} />
            </dl>
            <div className="mt-2.5 pt-2 border-t border-[#f3f4f6] flex items-center justify-between font-mono text-[11px] text-[#6b7280] tabular-nums">
              {BASE_CHARS.map((b, idx) => (
                <span key={b} className={idx === step.base ? "text-[#c2410c] font-semibold" : ""}>
                  {b}: {pct(step.probs[idx], 0)}
                </span>
              ))}
            </div>
          </>
        ) : (
          <p className="text-[13px] leading-[1.6] text-[#57534e]">
            The wheel repeats for all {built.nBases.toLocaleString()} bases. Likely bases cost a fraction of a bit of your file, unlikely ones cost more; on average the {built.profile.name} model spends {built.entropy.toFixed(2)} bits per base.
          </p>
        )}
      </div>

      {open && activeStep && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Probability and rANS math"
        >
          <div
            className="w-full max-w-2xl rounded-xl border border-[#e5e7eb] bg-white p-6 shadow-xl text-[#171717]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#ececec] pb-3">
              <div>
                <h3 className="text-[17px] font-semibold">Probability &amp; rANS Arithmetic Math</h3>
                <p className="mt-1 text-[13px] text-[#525252]">
                  Live calculation for Base <span className="font-mono text-[#171717]">#{activeStep.i + 1}</span>{" "}
                  after context <span className="font-mono text-[#171717]">{activeStep.ctx || "(start)"}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close popup"
                className="rounded-md p-1 text-[#6b7280] hover:bg-[#f5f5f5] hover:text-[#171717] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-[13px] text-[#525252]">
              <div className="rounded-lg border border-[#ececec] bg-[#fafafa] p-3.5">
                <p className="font-semibold text-[#171717]">1. Splitting the 4,096-slot wheel by Markov probability</p>
                <p className="mt-1">
                  The 12-bit wheel (<span className="font-mono text-[#171717]">2¹² = 4,096</span> slots) is partitioned proportionally to{" "}
                  <span className="font-mono text-[#171717]">P(b | context)</span>. Needle{" "}
                  <span className="font-mono text-[#171717]">{activeStep.slot}</span> falls into{" "}
                  <span className="font-mono text-[#c2410c] font-semibold">{BASE_CHARS[activeStep.base]}</span>:
                </p>
                <div className="mt-2.5 grid grid-cols-4 gap-2 font-mono text-[11.5px] tabular-nums">
                  {BASE_CHARS.map((b, idx) => {
                    const hit = idx === activeStep.base;
                    return (
                      <div
                        key={b}
                        className={`rounded-lg border p-2 ${
                          hit ? "border-[#f97316] bg-[#fff7ed] text-[#171717]" : "border-[#e5e7eb] bg-white"
                        }`}
                      >
                        <div className="font-semibold">{b} · {pct(activeStep.probs[idx])}</div>
                        <div className="text-[10.5px] text-[#6b7280] mt-0.5">
                          [{ranges[idx].start} .. {ranges[idx].end - 1}]
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-lg border border-[#fed7aa] bg-[#fff7ed] p-3.5">
                <p className="font-semibold text-[#c2410c]">2. How &quot;File bits spent&quot; is calculated (Shannon information)</p>
                <p className="mt-1 leading-relaxed">
                  Choosing a base with probability <span className="font-mono text-[#171717]">p</span> consumes{" "}
                  <span className="font-mono text-[#171717]">−log₂(p)</span> bits of your whitened file:
                </p>
                <p className="mt-2 rounded bg-white border border-[#e5e7eb] px-3 py-1.5 font-mono text-[12px] text-[#171717]">
                  −log₂({activeStep.probs[activeStep.base].toFixed(3)}) = {activeStep.bitsUsed.toFixed(2)} bits
                </p>
                <p className="mt-1.5 text-[12px] text-[#6b7280]">
                  Common bases (high p) spend fewer bits; rare bases (e.g. G in CG, low p) spend more bits, so the output base frequencies match the genome naturally.
                </p>
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button type="button" onClick={() => setOpen(false)} className="dna-btn dna-btn--primary">
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <dt className="text-[13px] text-[#6b7280]">{k}</dt>
      <dd className="font-mono text-[13px] font-medium tabular-nums">{v}</dd>
    </div>
  );
}

function AuditTable({ built }: { built: Built }) {
  const p = built.profile;
  const rows: [string, string, string, string][] = [
    ["GC content", pct(p.gc), pct(built.nat.gc), pct(built.naive.gc)],
    ["CpG vs expected", p.cpg < 0.5 ? "low" : "≈1", built.nat.cpgOE.toFixed(2), built.naive.cpgOE.toFixed(2)],
    ["Longest run", "≤ 5", String(built.nat.maxRun), String(built.naive.maxRun)],
    ["GC in 50-base windows", "—", `${pct(built.nat.winGcMin, 0)}–${pct(built.nat.winGcMax, 0)}`, `${pct(built.naive.winGcMin, 0)}–${pct(built.naive.winGcMax, 0)}`],
    ["3-mer divergence (bits)", "0", built.nat.kl3.toFixed(3), built.naive.kl3.toFixed(3)],
  ];
  return (
    <div className="dna-enter mt-6 overflow-hidden rounded-xl border border-[#ececec]">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-[#ececec] bg-[#fafaf9] text-left text-[12px] text-[#6b7280]">
            <th className="px-3 py-2 font-medium"><span className="sr-only">Measure</span></th>
            <th className="px-2 py-2 font-medium">Genome</th>
            <th className="px-2 py-2 font-medium">Natural</th>
            <th className="px-2 py-2 font-medium">Naive</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([k, a, b, c]) => (
            <tr key={k} className="border-b border-[#f3f3f2] last:border-0">
              <th scope="row" className="px-3 py-2 text-left font-normal text-[#57534e]">{k}</th>
              <td className="px-2 py-2 font-mono tabular-nums text-[#78716c]">{a}</td>
              <td className="px-2 py-2 font-mono font-medium tabular-nums text-[#171717]">{b}</td>
              <td className="px-2 py-2 font-mono tabular-nums text-[#b45309]">{c}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const CSS = `
.dna-root { font-feature-settings: "tnum"; }
.dna-root ::selection { background: #fed7aa; color: #171717; }
.dna-root ::-webkit-scrollbar { width: 10px; }
.dna-root ::-webkit-scrollbar-thumb { background: #e7e5e4; border-radius: 9999px; border: 3px solid #fff; }
.dna-btn {
  height: 34px; padding: 0 14px; border-radius: 9999px; font-size: 14px; font-weight: 500;
  border: 1px solid #e5e5e5; color: #171717; background: #fff; transition: background-color 150ms, transform 120ms;
}
.dna-btn:hover:not(:disabled) { background: #fafafa; }
.dna-btn:active:not(:disabled) { transform: scale(0.97); }
.dna-btn:disabled { color: #c4c4c4; cursor: not-allowed; }
.dna-btn:focus-visible, .dna-round:focus-visible, .dna-field:focus-visible { outline: 2px solid #f97316; outline-offset: 2px; }
.dna-btn--primary { background: #f97316; border-color: #f97316; color: #fff; }
.dna-btn--primary:hover:not(:disabled) { background: #ea6a0c; }
.dna-btn--primary:disabled { background: #fde3cf; border-color: #fde3cf; color: #fff; }
.dna-round {
  display: inline-flex; align-items: center; justify-content: center; height: 36px; width: 36px; flex-shrink: 0;
  border-radius: 9999px; border: 1px solid #e5e5e5; background: #fff; color: #171717;
  transition: background-color 150ms, transform 120ms;
}
.dna-round:hover:not(:disabled) { background: #fafafa; }
.dna-round:active:not(:disabled) { transform: scale(0.95); }
.dna-round:disabled { color: #d4d4d4; cursor: not-allowed; }
.dna-round--primary { background: #171717; border-color: #171717; color: #fff; }
.dna-round--primary:hover:not(:disabled) { background: #262626; }
.dna-field {
  height: 34px; border-radius: 8px; border: 1px solid #e5e5e5; background: #fff; padding: 0 8px;
  font-size: 13px; color: #171717; max-width: 240px;
}
.dna-field:focus { border-color: #f97316; }
.dna-label {
  position: absolute; left: 0; top: 0; white-space: nowrap; font-size: 13px; font-weight: 500; color: #292524;
  background: rgba(255,255,255,0.9); border: 1px solid #e7e5e4; border-radius: 6px; padding: 3px 9px;
  box-shadow: 0 1px 2px rgba(41,37,36,0.06); opacity: 0; will-change: transform, opacity;
}
.dna-label--quiet { background: transparent; border-color: transparent; box-shadow: none; color: #57534e; font-size: 12px; padding: 1px 4px; }
.dna-label--hot { color: #c2410c; border-color: #fdba74; background: #fff7ed; }
.dna-label--title { font-size: 15px; font-weight: 600; background: transparent; border-color: transparent; box-shadow: none; }
.dna-label--warn { color: #b45309; }
.dna-enter { animation: dna-enter 420ms cubic-bezier(0.16, 1, 0.3, 1) both; }
@keyframes dna-enter { from { opacity: 0; transform: translateY(6px); } }
@media (prefers-reduced-motion: reduce) { .dna-enter { animation: none; } .dna-btn, .dna-round { transition: none; } }
`;
