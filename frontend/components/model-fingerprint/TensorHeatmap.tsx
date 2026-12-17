"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { SafetensorsFile } from "@/lib/safetensors";

interface TensorHeatmapProps {
  original: SafetensorsFile | null;
  fingerprinted: SafetensorsFile | null;
}

function drawMatrixCanvas(
  canvas: HTMLCanvasElement | null,
  data: Float32Array,
  rows: number,
  cols: number,
  maxAbs: number,
  mode: "diverging" | "delta",
) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = (canvas.width = cols);
  const h = (canvas.height = rows);
  const img = ctx.createImageData(w, h);
  const scale = maxAbs > 0 ? maxAbs : 1;

  for (let i = 0; i < rows * cols; i++) {
    const val = data[i] ?? 0;
    let r = 255, g = 255, b = 255;
    if (mode === "diverging") {
      const t = Math.max(-1, Math.min(1, val / scale));
      if (t >= 0) {
        // White -> Blue (#2563eb)
        r = Math.round(255 - t * (255 - 37));
        g = Math.round(255 - t * (255 - 99));
        b = Math.round(255 - t * (255 - 235));
      } else {
        // White -> Coral (#f97316)
        const a = -t;
        r = Math.round(255 - a * (255 - 249));
        g = Math.round(255 - a * (255 - 115));
        b = Math.round(255 - a * (255 - 22));
      }
    } else {
      // White -> Coral (#f97316)
      const a = Math.max(0, Math.min(1, Math.abs(val) / scale));
      r = Math.round(255 - a * (255 - 249));
      g = Math.round(255 - a * (255 - 115));
      b = Math.round(255 - a * (255 - 22));
    }
    const p = i * 4;
    img.data[p] = r;
    img.data[p + 1] = g;
    img.data[p + 2] = b;
    img.data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

export function TensorHeatmap({ original, fingerprinted }: TensorHeatmapProps) {
  const tensorNames = useMemo(() => {
    const ref = fingerprinted ?? original;
    if (!ref) return [];
    return ref.headerOrder.filter((n) => ref.tensors[n]?.supported && ref.tensors[n].shape.length === 2);
  }, [original, fingerprinted]);

  const [selectedTensor, setSelectedTensor] = useState<string>("");
  const [amplify, setAmplify] = useState<number>(20);

  const activeName = tensorNames.includes(selectedTensor) ? selectedTensor : tensorNames[0] ?? "";

  const origRef = useRef<HTMLCanvasElement>(null);
  const fpRef = useRef<HTMLCanvasElement>(null);
  const deltaRef = useRef<HTMLCanvasElement>(null);

  const stats = useMemo(() => {
    if (!activeName) return null;
    const oEntry = original?.tensors[activeName];
    const fEntry = fingerprinted?.tensors[activeName];
    const entry = fEntry ?? oEntry;
    if (!entry?.data || entry.shape.length !== 2) return null;

    const [rows, cols] = entry.shape;
    const oData = oEntry?.data ?? entry.data;
    const fData = fEntry?.data ?? entry.data;
    const dData = new Float32Array(rows * cols);
    let maxW = 0;
    let maxD = 0;
    for (let i = 0; i < rows * cols; i++) {
      maxW = Math.max(maxW, Math.abs(oData[i]), Math.abs(fData[i]));
      const d = Math.abs(fData[i] - oData[i]);
      dData[i] = d * amplify;
      if (d > maxD) maxD = d;
    }
    return { rows, cols, oData, fData, dData, maxW, maxD };
  }, [activeName, original, fingerprinted, amplify]);

  useEffect(() => {
    if (!stats) return;
    drawMatrixCanvas(origRef.current, stats.oData, stats.rows, stats.cols, stats.maxW, "diverging");
    drawMatrixCanvas(fpRef.current, stats.fData, stats.rows, stats.cols, stats.maxW, "diverging");
    drawMatrixCanvas(deltaRef.current, stats.dData, stats.rows, stats.cols, Math.max(0.05, stats.maxW), "delta");
  }, [stats]);

  if (!activeName || !stats) return null;

  return (
    <Card className="border-[#e5e7eb] bg-white">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#171717]">
              2-D Tensor Weight Heatmaps
            </CardTitle>
            <CardDescription className="text-[11px]">
              Shape [{stats.rows} × {stats.cols}] · Max |w|={stats.maxW.toFixed(3)} · Max |Δw|={stats.maxD.toFixed(5)}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={activeName}
              onChange={(e) => setSelectedTensor(e.target.value)}
              className="text-xs font-mono border border-[#e5e7eb] rounded px-2 py-1 bg-white text-[#171717]"
            >
              {tensorNames.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-[11px] text-[#6b7280]">
              <span>Δ × {amplify} (exaggerated)</span>
              <input
                type="range"
                min={1}
                max={100}
                value={amplify}
                onChange={(e) => setAmplify(Number(e.target.value))}
                className="w-24 accent-[#f97316]"
              />
            </label>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { label: "Original", ref: origRef },
            { label: "Fingerprinted", ref: fpRef },
            { label: `|Δw| × ${amplify} (Exaggerated)`, ref: deltaRef },
          ].map((panel) => (
            <div key={panel.label} className="space-y-1 min-w-0">
              <div className="text-[11px] font-mono text-[#6b7280]">{panel.label}</div>
              <div className="border border-[#e5e7eb] rounded bg-[#fafafa] p-1 flex items-center justify-center">
                <canvas
                  ref={panel.ref}
                  style={{ imageRendering: "pixelated" }}
                  className="w-full max-w-full h-36 object-contain"
                />
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#6b7280] pt-1">
          <div className="flex items-center gap-2">
            <span>−{stats.maxW.toFixed(2)}</span>
            <span
              className="inline-block w-28 h-2.5 rounded border border-[#e5e7eb]"
              style={{ background: "linear-gradient(90deg, #f97316, #ffffff, #2563eb)" }}
            />
            <span>+{stats.maxW.toFixed(2)}</span>
          </div>
          <div className="flex items-center gap-2">
            <span>|Δw|=0</span>
            <span
              className="inline-block w-20 h-2.5 rounded border border-[#e5e7eb]"
              style={{ background: "linear-gradient(90deg, #ffffff, #f97316)" }}
            />
            <span>High |Δw|</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
