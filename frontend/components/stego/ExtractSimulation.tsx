"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check, X, Minus, Loader2, Play, SkipForward } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import type { TraceEvent } from "@/lib/universalStego";

type Status = "ok" | "fail" | "miss" | "skip";
type Ev<K extends TraceEvent["kind"]> = Extract<TraceEvent, { kind: K }>;

interface Stage {
  id: string;
  title: string;
  where: string; // what actually runs, and where
  status: Status;
  summary: string;
  body?: React.ReactNode;
}

const STEP_MS = 2300; // dwell per step so each can be read
const SKIP_MS = 700; // steps that did not run pass quickly
const CAND_MS = 650; // one tile-size candidate tested
const MAGIC_OK = 8; // matches the decoder's own threshold (<= 8 of 56 magic bits wrong)

const STATUS_STYLE: Record<Status, { ring: string; icon: React.ReactNode; label: string }> = {
  ok: { ring: "border-[#171717] bg-[#171717] text-white", icon: <Check className="w-3 h-3" />, label: "OK" },
  fail: { ring: "border-[#f97316] bg-[#f97316] text-white", icon: <X className="w-3 h-3" />, label: "FAILED" },
  miss: { ring: "border-[#f97316] bg-white text-[#f97316]", icon: <Minus className="w-3 h-3" />, label: "NOT PRESENT" },
  skip: { ring: "border-[#d4d4d8] bg-white text-[#a1a1aa]", icon: <Minus className="w-3 h-3" />, label: "SKIPPED" },
};

function Mono({ children }: { children: React.ReactNode }) {
  return <span className="font-mono text-[#171717]">{children}</span>;
}

/** Source image with the pixels the decoder refused to trust, and the winning tile grid, drawn on top. */
function SourceMap({
  src,
  paint,
  tile,
}: {
  src: string | null;
  paint?: Ev<"paint">;
  tile?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !src) return;
    const img = new Image();
    img.onload = () => {
      const W = paint?.w ?? img.naturalWidth;
      const H = paint?.h ?? img.naturalHeight;
      const outW = 360;
      const outH = Math.max(1, Math.round((outW * H) / W));
      c.width = outW;
      c.height = outH;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(img, 0, 0, outW, outH);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(0, 0, outW, outH);
      const k = W / outW;
      if (paint) {
        const px = ctx.getImageData(0, 0, outW, outH);
        for (let y = 0; y < outH; y++) {
          for (let x = 0; x < outW; x++) {
            if (paint.mask[Math.min(H - 1, Math.floor(y * k)) * W + Math.min(W - 1, Math.floor(x * k))]) {
              const o = (y * outW + x) * 4;
              px.data[o] = 249;
              px.data[o + 1] = 115;
              px.data[o + 2] = 22;
            }
          }
        }
        ctx.putImageData(px, 0, 0);
      }
      if (tile) {
        ctx.strokeStyle = "rgba(23,23,23,0.55)";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        for (let x = tile; x < W; x += tile) {
          ctx.beginPath();
          ctx.moveTo(x / k, 0);
          ctx.lineTo(x / k, outH);
          ctx.stroke();
        }
        for (let y = tile; y < H; y += tile) {
          ctx.beginPath();
          ctx.moveTo(0, y / k);
          ctx.lineTo(outW, y / k);
          ctx.stroke();
        }
      }
    };
    img.src = src;
  }, [src, paint, tile]);
  return <canvas ref={ref} className="w-full max-h-56 object-contain rounded border border-[#e5e7eb] bg-[#fafafa]" />;
}

/** The voted tile: each pixel's R/G/B = the three majority-voted LSBs. Looks like noise, which is the point. */
function VoteMap({ fold }: { fold: Ev<"fold"> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const T = fold.T;
    c.width = T;
    c.height = T;
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(T, T);
    for (let i = 0; i < T * T; i++) {
      img.data[i * 4] = fold.vote[i * 3] ? 249 : 23;
      img.data[i * 4 + 1] = fold.vote[i * 3 + 1] ? 255 : 23;
      img.data[i * 4 + 2] = fold.vote[i * 3 + 2] ? 255 : 23;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [fold]);
  return (
    <canvas
      ref={ref}
      style={{ imageRendering: "pixelated" }}
      className="w-24 h-24 rounded border border-[#e5e7eb] shrink-0"
    />
  );
}

function buildStages(ev: TraceEvent[], src: string | null, foldN: number): { stages: Stage[]; verdict: string } {
  const load = [...ev].reverse().find((e): e is Ev<"load"> => e.kind === "load");
  const lossy = ev.find((e): e is Ev<"lossy"> => e.kind === "lossy");
  const env = ev.find((e): e is Ev<"envelope"> => e.kind === "envelope");
  const paint = ev.find((e): e is Ev<"paint"> => e.kind === "paint");
  const folds = ev.filter((e): e is Ev<"fold"> => e.kind === "fold");
  const packets = ev.filter((e): e is Ev<"packet"> => e.kind === "packet");
  const decrypts = ev.filter((e): e is Ev<"decrypt"> => e.kind === "decrypt");
  const done = ev.find((e): e is Ev<"done"> => e.kind === "done");
  const lsb = ev.find((e): e is Ev<"lsb"> => e.kind === "lsb");

  const envOk = !!env?.found;
  const best = folds.reduce<Ev<"fold"> | undefined>((b, f) => (!b || f.magicErr < b.magicErr ? f : b), undefined);
  const locked = !!best && best.magicErr <= MAGIC_OK;
  const lastDecrypt = decrypts[decrypts.length - 1];
  const decOk = !!lastDecrypt?.ok;
  const paintedPct = paint ? (paint.painted / (paint.w * paint.h)) * 100 : 0;
  const tileMode = folds.length > 0;

  const stages: Stage[] = [];

  stages.push({
    id: "load",
    title: "Load & decode pixels exactly",
    where: "browser · createImageBitmap, colour management OFF",
    status: lossy ? "fail" : load ? "ok" : "skip",
    summary: lossy
      ? `${lossy.format} detected. Lossy re-encode rewrote every pixel.`
      : load
        ? `${load.format} · ${load.bytes.toLocaleString()} B${load.w ? ` · ${load.w}×${load.h} px` : ""}`
        : "—",
    body: (
      <p>
        The watermark lives in the lowest bit of each colour channel. If the browser applied a colour profile
        (gAMA / ICC) while decoding, every channel would shift by a digit and the bits would be gone, so the decoder asks for the
        raw pixels with <Mono>colorSpaceConversion: &quot;none&quot;</Mono>. Lossless formats (PNG, BMP) keep the
        bits; JPEG / WebP / GIF do not.
      </p>
    ),
  });

  stages.push({
    id: "envelope",
    title: "Probe the file tail (fast path)",
    where: "browser · byte scan for HELIXSIG footer",
    status: envOk ? "ok" : env ? "miss" : "skip",
    summary: envOk
      ? "Footer intact, packet parsed from the tail"
      : env
        ? "No footer. Tail was stripped by a crop or re-save"
        : "—",
    body: (
      <p>
        A freshly stamped file also carries an authenticated packet appended after the image data (marker{" "}
        <Mono>HELIXSIG</Mono>). It is instant to read, but any editor that re-saves the image drops those trailing
        bytes. That is why the decoder does not rely on it, and falls back to the pixels themselves.
        {env && !envOk ? <span className="block mt-1 text-[#6b7280]">Probe said: {env.reason}</span> : null}
      </p>
    ),
  });

  const skipPixels = envOk || !!lossy;

  stages.push({
    id: "paint",
    title: "Reject tampered pixels",
    where: "browser · neighbour-equality filter",
    status: skipPixels ? "skip" : paint ? "ok" : "skip",
    summary: paint
      ? `${paint.painted.toLocaleString()} px (${paintedPct.toFixed(2)}%) flagged as solid paint, excluded from voting`
      : "Not needed",
    body: (
      <div className="space-y-2">
        <p>
          Stamped LSBs look like noise, so two neighbouring pixels almost never share the exact same RGB. A pixel equal to two or more
          neighbours is almost surely a flat brush stroke. Those pixels (orange below) are not allowed to vote.
        </p>
        <SourceMap src={src} paint={paint} />
      </div>
    ),
  });

  const winFold = folds.find((f) => f.magicErr <= MAGIC_OK) ?? best;
  stages.push({
    id: "fold",
    title: "Fold every tile copy and majority-vote",
    where: "browser · modular fold, tile sizes 48–96 px",
    status: skipPixels ? "skip" : tileMode ? (locked ? "ok" : "fail") : "skip",
    summary: tileMode
      ? locked && winFold
        ? `Tile = ${winFold.T}×${winFold.T} px · ${winFold.copies} copies of every bit`
        : `No tile size matched the HLXTIL1 magic (best: ${best!.magicErr}/56 bits wrong)`
      : "Not needed",
    body: tileMode ? (
      <div className="space-y-3">
        <p>
          The packet is repeated over the whole image in a <Mono>T×T</Mono> tile. Pixel (x, y) is folded onto
          (x mod T, y mod T) so all copies of a bit land on the same cell, then each cell takes the majority.
          A few ruined copies lose the vote against the many clean ones. Each candidate T is tested by how many of
          the 56 magic bits come out wrong (≤ {MAGIC_OK} counts as a hit).
        </p>
        <div className="space-y-1">
          {folds.slice(0, foldN).map((f) => (
            <div key={f.T} className="flex items-center gap-2 text-[11px] font-mono">
              <span className="w-12 text-[#6b7280]">T={f.T}</span>
              <div className="flex-1 h-2 rounded bg-[#f4f4f5] overflow-hidden">
                <motion.div
                  className={`h-full ${f.magicErr <= MAGIC_OK ? "bg-[#171717]" : "bg-[#f97316]"}`}
                  initial={{ width: "0%" }}
                  animate={{ width: `${Math.max(3, 100 - (f.magicErr / 28) * 100)}%` }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                />
              </div>
              <span className={`w-24 text-right ${f.magicErr <= MAGIC_OK ? "text-[#171717] font-semibold" : "text-[#6b7280]"}`}>
                {f.magicErr}/56 wrong
              </span>
            </div>
          ))}
          {foldN < folds.length ? (
            <p className="text-[10px] text-[#f97316] pt-1">
              Folding the image at T={folds[foldN].T} and counting wrong magic bits…
            </p>
          ) : (
            <p className="text-[10px] text-[#6b7280] pt-1">
              Random noise gives about 28 wrong bits. Only the true tile size drops to 0–8.
            </p>
          )}
        </div>
        {winFold && foldN >= folds.length && (
          <div className="flex items-start gap-3">
            <VoteMap fold={winFold} />
            <div className="space-y-2 min-w-0 flex-1">
              <p className="text-[11px] text-[#6b7280]">
                Voted tile at T={winFold.T}: each pixel&apos;s R/G/B shows its three majority bits. Noise-like by design.
              </p>
              <SourceMap src={src} paint={paint} tile={locked ? winFold.T : undefined} />
            </div>
          </div>
        )}
      </div>
    ) : undefined,
  });

  stages.push({
    id: "lock",
    title: "Find where the tile starts (frame lock)",
    where: "browser · cyclic shift search",
    status: skipPixels ? "skip" : tileMode ? (locked ? "ok" : "fail") : "skip",
    summary:
      tileMode && best
        ? locked
          ? `Offset (${best.sx}, ${best.sy}) · ${56 - best.magicErr}/56 magic bits match`
          : "No offset reproduces the magic header"
        : "Not needed",
    body: (
      <p>
        A cropped image starts at some unknown position inside the original grid, so the folded tile is a cyclic rotation of the
        real one. The decoder tries every (dx, dy) shift and keeps the ones where the first 7 bytes read{" "}
        <Mono>HLXTIL1</Mono>. A crop only needs to be one tile wide and tall to contain every bit.
      </p>
    ),
  });

  const pk = packets[packets.length - 1];
  stages.push({
    id: "packet",
    title: "Read the packet header",
    where: "browser · byte parsing",
    status: envOk ? "skip" : pk ? "ok" : "skip",
    summary: pk ? `salt ${pk.saltHex.slice(0, 8)}… · IV ${pk.ivHex.slice(0, 8)}… · ${pk.cipherLen} B ciphertext` : "No header to read",
    body: pk ? (
      <div className="font-mono text-[11px] space-y-0.5 bg-[#fafafa] border border-[#e5e7eb] rounded p-2 break-all">
        <div>salt (16 B): {pk.saltHex}</div>
        <div>iv (12 B): {pk.ivHex}</div>
        <div>ciphertext + tag: {pk.cipherLen} B</div>
      </div>
    ) : undefined,
  });

  stages.push({
    id: "decrypt",
    title: "Derive the key and verify the auth tag",
    where: "browser · WebCrypto PBKDF2-SHA256 ×100,000 → AES-256-GCM",
    status: decrypts.length ? (decOk ? "ok" : "fail") : "skip",
    summary: decrypts.length
      ? decOk
        ? `Tag verified${lastDecrypt.ms ? ` in ${lastDecrypt.ms.toFixed(0)} ms` : ""}. Payload is authentic`
        : `Tag rejected${lastDecrypt.ms ? ` after ${lastDecrypt.ms.toFixed(0)} ms` : ""}`
      : "Never reached",
    body: (
      <p>
        Your passphrase is stretched 100,000 times with the packet&apos;s salt into a 256-bit key. AES-GCM then checks a
        128-bit tag over the ciphertext. A wrong passphrase, or even one flipped bit, fails the tag, so a pass means the
        recovered bits are exactly what was stamped. Nothing leaves your browser.
        {lsb ? <span className="block mt-1 text-[#6b7280]">Legacy pixel-LSB fallback tried: {lsb.ok ? "hit" : "no header"}.</span> : null}
      </p>
    ),
  });

  let verdict = "";
  if (done?.ok && envOk) {
    verdict = "Recovered from the appended container: the file was never re-saved, so the tail was still intact.";
  } else if (done?.ok && winFold) {
    verdict =
      `Recovered from the pixels alone. Every bit of the packet exists in ${winFold.copies} copies across the image, ` +
      (paint && paint.painted > 0
        ? `so the ${paintedPct.toFixed(2)}% painted pixels were out-voted by clean copies and the crop still held at least one full tile.`
        : "and the crop still held at least one full tile.");
  } else if (done && lossy) {
    verdict = "Not recoverable: the pixels were rewritten by a lossy encoder, so the embedded bits no longer exist.";
  } else if (done && tileMode && locked && !decOk) {
    verdict =
      "The tile was found and its header read correctly, so a watermark is there. The passphrase does not match the one used to stamp it, so the auth tag failed.";
  } else if (done && tileMode) {
    verdict =
      "No tile size reproduced the header. The pixels carry no intact watermark: the image was resized, rotated, screenshotted, re-encoded, or never stamped.";
  } else if (done) {
    verdict = done.error ?? "Nothing recoverable.";
  }

  return { stages, verdict };
}

/** Idle diagram: why a crop can still be decoded. Pure illustration, no file needed. */
function IdleExplainer() {
  const cols = 6;
  const rows = 4;
  return (
    <div className="space-y-3">
      <div className="relative rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-3">
        <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
          {Array.from({ length: cols * rows }, (_, i) => (
            <div
              key={i}
              className="aspect-square rounded-sm border border-[#e5e7eb] bg-white flex items-center justify-center text-[9px] font-mono text-[#a1a1aa]"
            >
              {i === 0 ? "H L X" : "copy"}
            </div>
          ))}
        </div>
        <motion.div
          className="absolute rounded border-2 border-dashed border-[#f97316] bg-[#f97316]/10"
          style={{ width: "44%", height: "58%" }}
          animate={{ left: ["12%", "40%", "26%", "12%"], top: ["10%", "26%", "34%", "10%"] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>
      <p className="text-[11px] text-[#6b7280] leading-relaxed">
        The encrypted packet is written again and again over the whole image, one copy per tile. Wherever you crop, the
        window (orange) still spans at least one tile&apos;s worth of every bit. The decoder folds the copies together
        and takes a majority vote, so scribbles and edge loss cannot erase it.
      </p>
    </div>
  );
}

export function ExtractSimulation({
  events,
  running,
  hasFile,
  previewUrl,
  fileName,
  onRun,
  onFinishedChange,
}: {
  events: TraceEvent[] | null;
  running: boolean;
  hasFile: boolean;
  previewUrl: string | null;
  fileName: string | null;
  onRun?: () => void;
  onFinishedChange?: (finished: boolean) => void;
}) {
  const [foldN, setFoldN] = useState(0); // tile-size candidates revealed so far
  const { stages, verdict } = useMemo(
    () => (events ? buildStages(events, previewUrl, foldN) : { stages: [] as Stage[], verdict: "" }),
    [events, previewUrl, foldN]
  );
  const stagesRef = useRef(stages);
  stagesRef.current = stages;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [shown, setShown] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [run, setRun] = useState(0); // bump to replay

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const skipAll = () => {
    clearTimers();
    setFoldN(events?.filter((e) => e.kind === "fold").length ?? 0);
    setShown(stagesRef.current.length + 1);
  };

  useEffect(() => {
    clearTimers();
    setShown(0);
    setFoldN(0);
    setOpen(null);
    if (!events) return;
    const nFolds = events.filter((e) => e.kind === "fold").length;
    const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
    let t = 500;
    stagesRef.current.forEach((s, i) => {
      const n = i + 1;
      const isFold = s.id === "fold" && nFolds > 0 && s.status !== "skip";
      at(t, () => setShown(n));
      if (isFold) {
        for (let k = 1; k <= nFolds; k++) at(t + 400 + k * CAND_MS, () => setFoldN(k));
        t += 400 + nFolds * CAND_MS + 1800;
      } else {
        t += s.status === "skip" ? SKIP_MS : STEP_MS;
      }
    });
    at(t, () => setShown(stagesRef.current.length + 1));
    return clearTimers;
  }, [events, run]);

  const finished = !!events && shown > stages.length;
  const ok = events?.some((e) => e.kind === "done" && e.ok);

  useEffect(() => {
    onFinishedChange?.(finished);
  }, [finished, onFinishedChange]);

  return (
    <Card>
      <CardHeader className="pb-3 border-b border-[#e5e7eb] flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="text-sm">Recovery Simulation</CardTitle>
          <CardDescription className="text-xs">
            Every step the decoder really ran on {fileName ? <span className="font-mono">{fileName}</span> : "your file"}, replayed in order.
          </CardDescription>
        </div>
        {events && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setRun((r) => r + 1)}
              className="h-7 px-2 rounded-md border border-[#e5e7eb] text-[11px] inline-flex items-center gap-1 cursor-pointer hover:bg-[#f4f4f5]"
            >
              <Play className="w-3 h-3" /> Replay
            </button>
            <button
              type="button"
              onClick={skipAll}
              className="h-7 px-2 rounded-md border border-[#e5e7eb] text-[11px] inline-flex items-center gap-1 cursor-pointer hover:bg-[#f4f4f5]"
            >
              <SkipForward className="w-3 h-3" /> Skip
            </button>
          </div>
        )}
      </CardHeader>
      <CardContent className="pt-4">
        {running ? (
          <div className="py-10 flex flex-col items-center gap-2 text-xs text-[#6b7280]">
            <Loader2 className="w-5 h-5 animate-spin text-[#f97316]" />
            Running the real decoder: scanning tile sizes and deriving the key…
          </div>
        ) : !events ? (
          <div className="space-y-3">
            <IdleExplainer />
            {hasFile ? (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-[#f97316] bg-[#fff7ed] p-3 text-[11px] text-[#171717]">
                <span>This diagram is only an illustration. Run the decoder to replay the real steps on your file.</span>
                {onRun && (
                  <button
                    type="button"
                    onClick={onRun}
                    className="h-7 px-3 rounded-md bg-[#171717] text-white text-[11px] cursor-pointer shrink-0"
                  >
                    Run decoder
                  </button>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-[#6b7280]">Upload an image and press Detect &amp; Recover Secret to watch it happen on your file.</p>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {stages.slice(0, shown).map((s, i) => {
              const st = STATUS_STYLE[s.status];
              const isOpen = open === s.id || (shown === i + 1 && !finished && s.status !== "skip" && open === null);
              return (
                <motion.div
                  key={`${run}-${s.id}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className={`rounded-lg border ${s.status === "skip" ? "border-[#e5e7eb] bg-white" : "border-[#e5e7eb] bg-[#fafafa]"}`}
                >
                  <button
                    type="button"
                    onClick={() => setOpen(isOpen ? "" : s.id)}
                    className="w-full flex items-start gap-3 p-3 text-left cursor-pointer"
                  >
                    <span className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${st.ring}`}>
                      {st.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-medium ${s.status === "skip" ? "text-[#a1a1aa]" : "text-[#171717]"}`}>
                          {i + 1}. {s.title}
                        </span>
                        <span className="text-[10px] font-mono text-[#6b7280] shrink-0">{st.label}</span>
                      </span>
                      <span className="block text-[11px] text-[#6b7280] mt-0.5">{s.summary}</span>
                      <span className="block text-[10px] font-mono text-[#a1a1aa] mt-0.5">{s.where}</span>
                    </span>
                  </button>
                  {isOpen && s.body && s.status !== "skip" && (
                    <div className="px-3 pb-3 pl-11 text-[11px] text-[#6b7280] leading-relaxed">{s.body}</div>
                  )}
                </motion.div>
              );
            })}

            {finished && verdict && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className={`rounded-lg border p-3 text-xs leading-relaxed ${
                  ok ? "border-[#171717] bg-white text-[#171717]" : "border-[#f97316] bg-[#fff7ed] text-[#171717]"
                }`}
              >
                <span className="block text-[10px] font-mono mb-1 text-[#f97316]">
                  {ok ? "WHY IT WAS RECOVERED" : "WHY IT WAS NOT RECOVERED"}
                </span>
                {verdict}
              </motion.div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
