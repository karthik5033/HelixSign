"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, KeyRound, Loader2, Pause, Play, RotateCcw } from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";
import { SIM } from "./simulationData";
import type { PipelineScene } from "./pipelineScene";
import { ELIGIBLE, GFP, STAMPED } from "./stegoData";
import { attemptDecode, DEMO_KEY, type DecodeAttempt } from "./stegoKeys";
import { runStealthCheck, type StealthResult } from "@/lib/mlPipelineClient";

const hex16 = (v: number) => `0x${v.toString(16).toUpperCase().padStart(4, "0")}`;
const windowChanges = SIM.windowCodons.filter((c) => c.from !== c.to);
const example = (index: number) => SIM.windowCodons.find((c) => c.index === index)!;
const leu = example(6);
const thr = example(8);
const glu = example(16);

interface Step {
  short: string;
  title: string;
  body: string;
  values: [string, string][];
  /** Interactive panel under the values. */
  extra?: "stealth" | "keys";
}

const STEPS: Step[] = [
  {
    short: "Identity",
    title: "Name who owns the construct",
    body:
      "Every stamp records an owner, a project and a batch. The registry turns each name into a 16-bit code: the first two bytes of SHA-256 over kind:name, moved to the next free code if another name already holds it.",
    values: [
      [`owner “${SIM.names.owner}”`, hex16(SIM.codes.ownerCode)],
      [`project “${SIM.names.project}”`, hex16(SIM.codes.projectCode)],
      [`batch “${SIM.names.batch}”`, hex16(SIM.codes.batchCode)],
    ],
  },
  {
    short: "MAC",
    title: "Seal the codes with a MAC",
    body:
      "The three codes fill six bytes. Two more bytes authenticate them: HMAC-SHA256 over those six bytes, keyed with a per-owner key that HKDF derives from the master secret, cut to 16 bits. Without the master key nobody can forge a payload that verifies.",
    values: [
      ["Payload, 8 bytes", SIM.payloadHex.join(" ")],
      ["MAC", `0x${SIM.payloadHex[6]}${SIM.payloadHex[7]}`],
      ["Owner key", "HKDF(master, owner code)"],
      ["MAC context", "HelixSign-Payload-MAC-v1"],
    ],
  },
  {
    short: "Reed–Solomon",
    title: "Add parity so damage can be repaired",
    body:
      "Reed–Solomon over GF(2⁸) appends eight parity bytes. The 16-byte codeword survives up to four corrupted bytes, or eight that are known to be missing, so a stamp outlives point mutations and sequencing errors.",
    values: [
      ["Data", SIM.codewordHex.slice(0, 8).join(" ")],
      ["Parity", SIM.codewordHex.slice(8).join(" ")],
      ["Codeword", "16 bytes, 128 bits"],
      ["Repairs", "4 byte errors or 8 erasures"],
    ],
  },
  {
    short: "Bits",
    title: "Unpack the codeword into bits",
    body:
      "The codeword is read most significant bit first into 128 bits. Each bit will become one codon choice in the gene. Ones are orange, zeros are grey.",
    values: [
      [`Byte 0x${SIM.codewordHex[0]}`, SIM.bits.slice(0, 8)],
      [`Byte 0x${SIM.codewordHex[15]}`, SIM.bits.slice(120, 128)],
      ["Ones", `${[...SIM.bits].filter((b) => b === "1").length} of 128`],
    ],
  },
  {
    short: "Carriers",
    title: "Choose which codons carry bits",
    body:
      "Only a codon whose amino acid has a synonymous alternative can hold a bit. Met, Trp, stop codons and Gly, which has no bit pair in the E. coli table, are skipped. The rest are shuffled by an HMAC-DRBG seeded from the master key and the sequence length, so the verifier can rebuild the order and nobody else can.",
    values: [
      ["Gene", `sfGFP, ${SIM.sequenceLength} bp, ${SIM.codonCount} codons`],
      ["Eligible codons", String(SIM.eligibleCodons)],
      ["Bits 0 to 5 go to codons", SIM.positions.slice(0, 6).join(", ")],
      ["Copies", `1 full + ${SIM.eligibleCodons - 128} bits of a 2nd`],
    ],
  },
  {
    short: "Swap",
    title: "Swap codons without changing the protein",
    body:
      "At each carrier the bit picks one of the two most frequent E. coli codons for that amino acid: the first means 0, the second means 1. A codon that already matches stays. The protein is then compared residue by residue, and any difference aborts the stamp.",
    values: [
      [`Codon ${leu.index}, Leu, bit ${leu.bit}`, `${leu.from} → ${leu.to}`],
      [`Codon ${thr.index}, Thr, bit ${thr.bit}`, `${thr.from} → ${thr.to}`],
      [`Codon ${glu.index}, Glu, bit ${glu.bit}`, `${glu.from} kept`],
      ["Rewritten in this window", `${windowChanges.length} of ${SIM.windowCodons.length} codons`],
    ],
  },
  {
    short: "Registry",
    title: "Register the stamped gene",
    body:
      "The stamped sequence translates to exactly the same protein. Its SHA-256 hash goes into the registry with the carrier positions, so an untouched copy is recognised by a single lookup.",
    values: [
      ["Codons rewritten", `${SIM.mutations} of ${SIM.codonCount}`],
      ["GC content", `${SIM.gcBefore}% → ${SIM.gcAfter}%`],
      ["Protein identity", "100%"],
      ["SHA-256", `${SIM.stampedHash.slice(0, 16)}…`],
    ],
  },
  {
    short: "Verify",
    title: "Read the signature back",
    body:
      "Verification looks the hash up first. If the sample was edited, it is aligned to the closest registered construct and the carrier positions are mapped through the alignment. Each carrier codon yields a soft bit, copies are combined by confidence-weighted voting, Reed–Solomon repairs what is left, and the MAC decides.",
    values: [
      ["Recovered", `${hex16(SIM.decoded.ownerCode)} ${hex16(SIM.decoded.projectCode)} ${hex16(SIM.decoded.batchCode)}`],
      ["MAC", SIM.decoded.macValid ? "valid" : "invalid"],
      ["Bytes repaired", String(SIM.decoded.errorsCorrected)],
      ["Confidence", String(SIM.decoded.confidence)],
    ],
  },
  {
    short: "Key → carriers",
    title: "The secret key decides where the bits hide",
    body:
      "Which codons carry which bits is not written anywhere in the gene. buildCarrierLayout feeds the master key through HKDF with CARRIER_SALT and HKDF_INFO plus the sequence length, runs an HMAC-DRBG from that seed and Fisher–Yates shuffles the eligible codons. The verifier repeats this with the same key. Without it, the 209 slots have no visible order.",
    values: [
      ["HKDF salt", "HelixSign-Carrier-Salt-v1"],
      ["HKDF info", `HelixSign-Carrier-v1|length=${SIM.sequenceLength}`],
      ["Bits 0 to 3 go to codons", SIM.positions.slice(0, 4).join(", ")],
      ["Possible orders", "209! ≈ 10³⁹⁶"],
    ],
  },
  {
    short: "Stealth",
    title: "Can a detector tell it from a natural gene?",
    body:
      "There is no GAN in HelixSign. The live stamp is a fixed rule (the ML service's /ml/embed makes the same rank-pair swap), and it shifts codon usage and GC enough for a trained warden to notice. The research embedder DPE samples carrier codons from the host's own distribution instead; its dpe_neural variant gets that distribution from NMC, a masked-codon Transformer. Detectors are trained separately to judge the result, never adversarially.",
    values: [
      ["Live rank-2 swap, k-mer AUC", "0.914"],
      ["DPE + NMC (dpe_neural)", "0.794"],
      ["Best DPE (dicodon context)", "0.736"],
      ["GC content, whole gene", `${SIM.gcBefore}% → ${SIM.gcAfter}%`],
    ],
    extra: "stealth",
  },
  {
    short: "Keys",
    title: "Owner key vs outsider key",
    body:
      "Both rows run the backend's real key derivation in this browser with WebCrypto, read 64 payload bits from the codons that key points to, and check the MAC under that key. The owner's key lands on the true carriers (orange) and the MAC holds. Any other key reads codons that hold nothing (dark), decodes noise, and the MAC fails, so it can neither read nor forge an owner. Type a key to try.",
    values: [],
    extra: "keys",
  },
];

const AUTOPLAY_MS = 6500;
const STEP_COUNT = STEPS.length;

/** "page" fills the /simulation route; "embedded" is a bordered section for the landing page. */
export function HelixSimulation({ variant = "page" }: { variant?: "page" | "embedded" }) {
  const embedded = variant === "embedded";
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PipelineScene | null>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const stepRef = useRef(step);
  const [outsiderKey, setOutsiderKey] = useState("my-best-guess");
  const [attempts, setAttempts] = useState<{ own: DecodeAttempt; other: DecodeAttempt; key: string } | null>(null);
  const attemptsRef = useRef(attempts);
  const [stealth, setStealth] = useState<{ state: "idle" | "running" | "done" | "offline"; result?: StealthResult }>({ state: "idle" });

  useEffect(() => {
    let stale = false;
    Promise.all([
      attemptDecode(DEMO_KEY, STAMPED, ELIGIBLE, SIM.positions),
      attemptDecode(outsiderKey, STAMPED, ELIGIBLE, SIM.positions),
    ]).then(([own, other]) => !stale && setAttempts({ own, other, key: outsiderKey }));
    return () => {
      stale = true;
    };
  }, [outsiderKey]);

  useEffect(() => {
    attemptsRef.current = attempts;
    if (attempts) sceneRef.current?.setKeyComparison(attempts.own, attempts.other, attempts.key);
  }, [attempts]);

  const runDetectors = async () => {
    setStealth({ state: "running" });
    try {
      setStealth({ state: "done", result: await runStealthCheck(STAMPED, GFP.sequence) });
    } catch {
      setStealth({ state: "offline" });
    }
  };

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let instance: PipelineScene | null = null;
    (async () => {
      // Labels are drawn to canvas, so the webfonts must be ready first.
      await document.fonts.ready;
      const { PipelineScene } = await import("./pipelineScene");
      if (cancelled || !mountRef.current) return;
      try {
        instance = new PipelineScene(mountRef.current, reducedMotion);
        sceneRef.current = instance;
        instance.setStep(stepRef.current);
        const a = attemptsRef.current;
        if (a) instance.setKeyComparison(a.own, a.other, a.key);
      } catch {
        setWebglFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      instance?.dispose();
      sceneRef.current = null;
    };
  }, [reducedMotion]);

  useEffect(() => {
    stepRef.current = step;
    sceneRef.current?.setStep(step);
  }, [step]);

  useEffect(() => {
    if (!playing) return;
    if (step >= STEP_COUNT - 1) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setStep((s) => Math.min(s + 1, STEP_COUNT - 1)), AUTOPLAY_MS);
    return () => window.clearTimeout(id);
  }, [playing, step]);

  const go = useCallback((next: number) => {
    setStep(Math.max(0, Math.min(STEP_COUNT - 1, next)));
  }, []);

  const onArrow = useCallback(
    (e: { key: string; target: EventTarget | null }) => {
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowRight") go(stepRef.current + 1);
      if (e.key === "ArrowLeft") go(stepRef.current - 1);
    },
    [go],
  );

  // The full page owns the keyboard; embedded on the landing page, arrows only work with focus inside it.
  useEffect(() => {
    if (embedded) return;
    window.addEventListener("keydown", onArrow);
    return () => window.removeEventListener("keydown", onArrow);
  }, [embedded, onArrow]);

  const togglePlay = () => {
    if (step >= STEP_COUNT - 1) {
      setStep(0);
      setPlaying(true);
      return;
    }
    setPlaying((p) => !p);
  };

  const current = STEPS[step];
  const atEnd = step >= STEP_COUNT - 1;

  return (
    <div
      onKeyDown={embedded ? onArrow : undefined}
      className={
        embedded
          ? "sim-root flex flex-col overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white text-left text-[#171717] lg:h-[620px]"
          : "sim-root flex min-h-dvh flex-col bg-white text-[#171717] lg:h-dvh lg:overflow-hidden"
      }
    >
      {!embedded && (
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#ececec] px-4 sm:px-6">
        <Link href="/" className="inline-flex items-center gap-2.5 rounded-md select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f97316]">
          <AppLogo size="md" showText={false} />
          <span className="font-semibold tracking-[-0.03em] text-[17px] leading-none">HelixSign</span>
        </Link>
        <nav className="flex items-center gap-5 text-[14px] font-medium text-[#6b7280]">
          <Link href="/architecture" className="hidden sm:inline hover:text-[#171717] transition-colors">Architecture</Link>
          <Link href="/docs" className="hover:text-[#171717] transition-colors">Docs</Link>
        </nav>
      </header>
      )}

      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section className="relative flex min-h-0 min-w-0 flex-col lg:flex-1" aria-label="3D view of the stamping pipeline">
          <div className={`relative lg:h-auto lg:flex-1 ${embedded ? "h-[380px] sm:h-[440px]" : "h-[58vh] min-h-[320px]"}`}>
            <div ref={mountRef} className="absolute inset-0" aria-hidden="true" />
            {webglFailed && (
              <p className="absolute inset-0 flex items-center justify-center px-8 text-center text-[15px] text-[#6b7280]">
                The 3D view needs WebGL, which this browser has turned off. The steps and values still describe every stage.
              </p>
            )}
            <div className="pointer-events-none absolute left-4 top-4 sm:left-6 sm:top-5">
              {embedded ? (
                <p className="text-[15px] font-semibold tracking-[-0.01em]">How a signature gets into DNA</p>
              ) : (
                <h1 className="text-[15px] font-semibold tracking-[-0.01em]">How a signature gets into DNA</h1>
              )}
              <p className="mt-0.5 text-[13px] text-[#6b7280]">sfGFP, stamped by the real HelixSign core</p>
            </div>
          </div>

          <div className="shrink-0 border-t border-[#ececec] bg-white px-3 py-3 sm:px-5">
            <div className="flex items-center gap-2 sm:gap-3">
              <button type="button" onClick={() => go(step - 1)} disabled={step === 0} aria-label="Previous step" className="sim-btn">
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                aria-label={playing ? "Pause" : atEnd ? "Replay from the start" : "Play"}
                className="sim-btn sim-btn-primary"
              >
                {playing ? <Pause className="h-4 w-4" aria-hidden="true" /> : atEnd ? <RotateCcw className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
              </button>
              <button type="button" onClick={() => go(step + 1)} disabled={atEnd} aria-label="Next step" className="sim-btn">
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <ol className="ml-1 flex min-w-0 flex-1 gap-1" aria-label="Pipeline steps">
                {STEPS.map((s, i) => (
                  <li key={s.short} className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPlaying(false);
                        go(i);
                      }}
                      aria-current={i === step ? "step" : undefined}
                      aria-label={`Step ${i + 1}: ${s.title}`}
                      className="group flex w-full flex-col gap-1.5 rounded-md px-1 py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#f97316]"
                    >
                      <span className="relative block h-[3px] w-full overflow-hidden rounded-full bg-[#ececec]">
                        <span
                          key={`${i}-${step}-${playing}`}
                          className={`absolute inset-y-0 left-0 rounded-full bg-[#f97316] ${
                            i < step ? "w-full" : i === step ? (playing && !reducedMotion ? "sim-fill" : "w-full") : "w-0"
                          }`}
                          style={i === step && playing ? { animationDuration: `${AUTOPLAY_MS}ms` } : undefined}
                        />
                      </span>
                      <span
                        className={`hidden truncate text-[12px] font-medium tabular-nums xl:block ${
                          i === step ? "text-[#171717]" : "text-[#9ca3af] group-hover:text-[#525252]"
                        }`}
                      >
                        {i + 1}. {s.short}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <aside className={`shrink-0 border-t border-[#ececec] lg:overflow-y-auto lg:border-l lg:border-t-0 ${embedded ? "lg:w-[380px]" : "lg:w-[420px]"}`}>
          <div className="px-5 py-6 sm:px-7 lg:py-8" aria-live="polite">
            <p className="text-[13px] font-medium tabular-nums text-[#9ca3af]">
              Step {step + 1} of {STEP_COUNT}
            </p>
            <h2 key={step} className="sim-enter mt-2 text-[26px] font-semibold leading-[1.15] tracking-[-0.025em] text-balance">
              {current.title}
            </h2>
            <p key={`b${step}`} className="sim-enter mt-3 max-w-[60ch] text-[15px] leading-[1.65] text-[#525252]">
              {current.body}
            </p>

            <dl key={`v${step}`} className="sim-enter mt-6 border-t border-[#ececec]">
              {current.values.map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-4 border-b border-[#ececec] py-2.5">
                  <dt className="text-[13px] text-[#6b7280]">{k}</dt>
                  <dd className="text-right font-mono text-[13px] font-medium tabular-nums text-[#171717] break-all">{v}</dd>
                </div>
              ))}
            </dl>

            {current.extra === "stealth" && <StealthPanel stealth={stealth} onRun={runDetectors} />}
            {current.extra === "keys" && <KeyPanel attempts={attempts} value={outsiderKey} onChange={setOutsiderKey} />}

            <div className="mt-6 flex items-center gap-3">
              <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className="sim-text-btn">
                Back
              </button>
              <button type="button" onClick={() => go(step + 1)} disabled={atEnd} className="sim-text-btn sim-text-btn-primary">
                {atEnd ? "Done" : `Next: ${STEPS[step + 1].short}`}
              </button>
            </div>

            <p className="mt-8 text-[12px] leading-[1.6] text-[#9ca3af]">
              Values come from running the HelixSign core on the sfGFP coding sequence with the public test key from backend/tests/setup.ts. A production
              key gives different codes, MAC and carrier order; the steps are the same. Use the arrow keys to move between steps.
            </p>
            {embedded && (
              <Link
                href="/simulation"
                className="mt-4 inline-flex text-[14px] font-medium text-[#171717] underline decoration-[#f97316] decoration-2 underline-offset-4 hover:text-[#f97316] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f97316]"
              >
                Open the full-screen simulation
              </Link>
            )}
          </div>
        </aside>
      </main>

      <style>{`
        .sim-btn {
          display: inline-flex; align-items: center; justify-content: center;
          height: 36px; width: 36px; flex-shrink: 0; border-radius: 9999px;
          border: 1px solid #e5e5e5; background: #fff; color: #171717;
          transition: background-color 150ms, border-color 150ms, transform 120ms;
        }
        .sim-btn:hover:not(:disabled) { background: #fafafa; border-color: #d4d4d4; }
        .sim-btn:active:not(:disabled) { transform: scale(0.95); }
        .sim-btn:disabled { color: #d4d4d4; cursor: not-allowed; }
        .sim-btn:focus-visible, .sim-text-btn:focus-visible { outline: 2px solid #f97316; outline-offset: 2px; }
        .sim-btn-primary { background: #171717; border-color: #171717; color: #fff; }
        .sim-btn-primary:hover:not(:disabled) { background: #262626; border-color: #262626; }
        .sim-text-btn {
          height: 36px; padding: 0 14px; border-radius: 9999px; font-size: 14px; font-weight: 500;
          border: 1px solid #e5e5e5; color: #171717; background: #fff; transition: background-color 150ms, transform 120ms;
        }
        .sim-text-btn:hover:not(:disabled) { background: #fafafa; }
        .sim-text-btn:active:not(:disabled) { transform: scale(0.97); }
        .sim-text-btn:disabled { color: #c4c4c4; cursor: not-allowed; }
        .sim-text-btn-primary { background: #f97316; border-color: #f97316; color: #fff; }
        .sim-text-btn-primary:hover:not(:disabled) { background: #ea6a0c; }
        .sim-text-btn-primary:disabled { background: #fde3cf; border-color: #fde3cf; color: #fff; }
        .sim-fill { width: 0; animation-name: sim-fill; animation-timing-function: linear; animation-fill-mode: forwards; }
        @keyframes sim-fill { to { width: 100%; } }
        .sim-enter { animation: sim-enter 420ms cubic-bezier(0.16, 1, 0.3, 1) both; }
        @keyframes sim-enter { from { opacity: 0; transform: translateY(6px); filter: blur(2px); } }
        @media (prefers-reduced-motion: reduce) {
          .sim-enter { animation: none; }
          .sim-btn, .sim-text-btn { transition: none; }
        }
      `}</style>
    </div>
  );
}

const hexWord = (v: number) => `0x${v.toString(16).toUpperCase().padStart(4, "0")}`;

function StealthPanel({ stealth, onRun }: { stealth: { state: string; result?: StealthResult }; onRun: () => void }) {
  const r = stealth.result;
  const rows: [string, number | undefined][] = r
    ? [
        ["Original sfGFP, k-mer / CNN", r.wildtype?.kmerDetectorProb],
        ["", r.wildtype?.cnnDetectorProb],
        ["Stamped sfGFP, k-mer / CNN", r.kmerProbability],
        ["", r.cnnProbability],
        ["Naive tag, k-mer / CNN", r.naiveTag?.kmerDetectorProb],
        ["", r.naiveTag?.cnnDetectorProb],
      ]
    : [];
  return (
    <div className="mt-6 rounded-xl border border-[#ececec] p-4">
      <p className="text-[13px] font-semibold">Live detectors (/api/stealth)</p>
      {r ? (
        <dl className="mt-2">
          {[0, 2, 4].map((i) => (
            <div key={i} className="flex items-baseline justify-between gap-4 py-1">
              <dt className="text-[13px] text-[#6b7280]">{rows[i][0]}</dt>
              <dd className="font-mono text-[13px] tabular-nums">
                {rows[i][1]?.toFixed(3) ?? "–"} / {rows[i + 1][1]?.toFixed(3) ?? "–"}
              </dd>
            </div>
          ))}
          <p className={`mt-2 text-[12px] ${r.scoreSource === "ml-service" ? "text-[#15803d]" : "text-[#b45309]"}`}>
            {r.scoreSource === "ml-service"
              ? "Probability of “watermarked” from the ML service's trained detectors. One gene's scores are noisy; the AUCs above, over 568 test genes, are the measure that counts."
              : "Stub scores: the ML service is not attached, so these are placeholders, not measurements."}
          </p>
        </dl>
      ) : (
        <>
          <p className="mt-1 text-[12px] leading-[1.6] text-[#6b7280]">
            {stealth.state === "offline"
              ? "The backend did not answer. Start it on :3001 and try again."
              : "Send this stamped gene and the original to the trained k-mer and CNN detectors. Nothing is written to the registry."}
          </p>
          <button type="button" onClick={onRun} disabled={stealth.state === "running"} className="sim-text-btn sim-text-btn-primary mt-3 inline-flex items-center gap-2">
            {stealth.state === "running" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
            {stealth.state === "offline" ? "Retry" : "Run the detectors"}
          </button>
        </>
      )}
    </div>
  );
}

function KeyPanel({
  attempts,
  value,
  onChange,
}: {
  attempts: { own: DecodeAttempt; other: DecodeAttempt } | null;
  value: string;
  onChange: (v: string) => void;
}) {
  const Row = ({ who, a }: { who: string; a?: DecodeAttempt }) => (
    <div className="border-b border-[#ececec] py-2.5 last:border-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-medium">{who}</span>
        {a && (
          <span className={`rounded-full px-2 py-0.5 text-[12px] font-medium ${a.macValid ? "bg-[#fff7ed] text-[#c2410c]" : "bg-[#f5f5f5] text-[#404040]"}`}>
            {a.macValid ? "MAC verified" : "MAC fails"}
          </span>
        )}
      </div>
      {a && (
        <p className="mt-1 font-mono text-[12px] tabular-nums text-[#525252]">
          codes {a.codes.map(hexWord).join(" ")} · {a.aligned}/64 on true carriers
        </p>
      )}
    </div>
  );
  return (
    <div className="mt-6 rounded-xl border border-[#ececec] p-4">
      <label className="flex items-center gap-2 rounded-md border border-[#e5e5e5] px-2.5 py-1.5 focus-within:border-[#f97316]">
        <KeyRound className="h-4 w-4 shrink-0 text-[#9ca3af]" aria-hidden="true" />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          className="w-full bg-transparent font-mono text-[13px] outline-none"
          placeholder="type any key"
          aria-label="Outsider key"
        />
      </label>
      <div className="mt-2">
        <Row who="Owner key (1111…1111)" a={attempts?.own} />
        <Row who="Outsider key" a={attempts?.other} />
      </div>
      <p className="mt-2 text-[11px] leading-[1.6] text-[#9ca3af]">
        Shortcut: reads one copy and skips tile voting and Reed–Solomon, which the untouched gene doesn&apos;t need. Even with the positions, an outsider
        could read the codes (they are signed, not encrypted) but not sign a different owner.
      </p>
    </div>
  );
}
