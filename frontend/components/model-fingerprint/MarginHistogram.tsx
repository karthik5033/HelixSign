"use client";

import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface MarginHistogramProps {
  marginsBefore: number[];
  marginsAfter?: number[];
  threshold?: number;
  afterLabel?: string;
}

export function MarginHistogram({
  marginsBefore,
  marginsAfter,
  threshold = 0,
  afterLabel = "After Attack",
}: MarginHistogramProps) {
  const W = 520;
  const H = 220;
  const pad = { top: 20, right: 20, bottom: 36, left: 42 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const allVals = [...marginsBefore, ...(marginsAfter ?? [])];
  const minV = Math.min(-0.1, ...allVals);
  const maxV = Math.max(0.25, ...allVals);
  const span = maxV - minV || 1;

  const numBins = 10;
  const binCounts = (arr: number[]) => {
    const counts = new Array<number>(numBins).fill(0);
    for (const v of arr) {
      const idx = Math.min(numBins - 1, Math.max(0, Math.floor(((v - minV) / span) * numBins)));
      counts[idx]++;
    }
    return counts;
  };

  const bCounts = binCounts(marginsBefore);
  const aCounts = marginsAfter ? binCounts(marginsAfter) : null;
  const maxCount = Math.max(1, ...bCounts, ...(aCounts ?? [0]));

  const binW = plotW / numBins;
  const threshX = pad.left + ((threshold - minV) / span) * plotW;

  return (
    <Card className="border-[#e5e7eb] bg-white">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#171717]">
              64-Bit Projection Margin Distribution
            </CardTitle>
            <CardDescription className="text-[11px]">
              Signed projection margins b_j · (X_j · w); values &gt; 0 decode correctly
            </CardDescription>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-mono text-[#6b7280]">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#171717]" /> Clean
            </span>
            {aCounts && (
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#f97316]" /> {afterLabel}
              </span>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Projection margin histogram">
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const y = pad.top + plotH - f * plotH;
            return (
              <g key={f}>
                <line x1={pad.left} y1={y} x2={pad.left + plotW} y2={y} stroke="#e5e7eb" />
                <text x={pad.left - 6} y={y + 3} textAnchor="end" className="font-mono" fontSize="9.5" fill="#6b7280">
                  {Math.round(f * maxCount)}
                </text>
              </g>
            );
          })}

          {bCounts.map((cnt, i) => {
            const xBase = pad.left + i * binW + 3;
            const singleW = aCounts ? (binW - 8) / 2 : binW - 6;
            const h1 = (cnt / maxCount) * plotH;
            const h2 = aCounts ? (aCounts[i] / maxCount) * plotH : 0;
            const binMid = minV + ((i + 0.5) / numBins) * span;
            return (
              <g key={i}>
                <rect x={xBase} y={pad.top + plotH - h1} width={singleW} height={h1} fill="#171717" opacity="0.82" rx="1.5" />
                {aCounts && (
                  <rect
                    x={xBase + singleW + 2}
                    y={pad.top + plotH - h2}
                    width={singleW}
                    height={h2}
                    fill="#f97316"
                    opacity="0.85"
                    rx="1.5"
                  />
                )}
                {i % 2 === 0 && (
                  <text
                    x={pad.left + (i + 0.5) * binW}
                    y={pad.top + plotH + 15}
                    textAnchor="middle"
                    className="font-mono"
                    fontSize="9"
                    fill="#6b7280"
                  >
                    {binMid.toFixed(2)}
                  </text>
                )}
              </g>
            );
          })}

          <line
            x1={threshX}
            y1={pad.top}
            x2={threshX}
            y2={pad.top + plotH}
            stroke="#dc2626"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
          <text x={threshX + 4} y={pad.top + 11} className="font-mono" fontSize="9.5" fill="#dc2626">
            Decision (0.0)
          </text>
        </svg>
      </CardContent>
    </Card>
  );
}
