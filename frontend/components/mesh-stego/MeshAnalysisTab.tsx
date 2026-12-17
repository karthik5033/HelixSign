"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowRight,
  CheckCircle2,
  Play,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MetricCard } from "@/components/shared/MetricCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { StructureViewer, type ViewerMode } from "@/components/mesh-stego/StructureViewer";
import { parsePdb, type Mesh, type Structure } from "@/lib/structureFormats";
import { SAMPLE_STRUCTURES } from "@/lib/sampleStructures";
import { DEFAULT_QIM_DELTA, embed, type EmbedResult } from "@/lib/meshStego";
import { runAttackMatrix, type AttackMatrixRow } from "@/lib/meshAttacks";
import {
  compare,
  type FitnessMetrics,
  type ProteinFitnessMetrics,
} from "@/lib/structureFitness";

const CORAL = "#f97316";
const INK = "#171717";
const MUTED = "#6b7280";
const RULE = "#e5e7eb";

function isStructure(x: Structure | Mesh): x is Structure {
  return "atoms" in x;
}

type SortField = "attack" | "mode" | "verdict" | "bitErrorRate" | "confidence" | "rmsdOfAttack";

interface MeshAnalysisTabProps {
  originalData: Structure | Mesh | null;
  sourceName: string;
  embedResult: EmbedResult<Structure | Mesh> | null;
  fitness: FitnessMetrics | null;
  owner: string;
  secret: string;
  delta: number;
  onSendToExtract: (
    name: string,
    attacked: Structure | Mesh,
    refOriginal: Structure | Mesh,
    usedOwner: string,
    usedSecret: string,
    usedDelta: number,
  ) => void;
}

function SvgLineChart({
  title,
  subtitle,
  points,
  xLabels,
  offScaleNote,
}: {
  title: string;
  subtitle: string;
  points: Array<{ xIdx: number; yPct: number; verdict: string }>;
  xLabels: string[];
  offScaleNote?: string;
}) {
  const W = 520;
  const H = 220;
  const pad = { top: 20, right: offScaleNote ? 92 : 20, bottom: 38, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const n = Math.max(1, xLabels.length - 1);

  const coords = points.map((p) => ({
    x: pad.left + (p.xIdx / n) * plotW,
    y: pad.top + plotH - (Math.max(0, Math.min(100, p.yPct)) / 100) * plotH,
    ...p,
  }));

  const pathD =
    coords.length > 0
      ? coords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ")
      : "";

  return (
    <Card className="border-[#e5e7eb] bg-white">
      <CardHeader className="pb-2">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#171717]">
          {title}
        </CardTitle>
        <CardDescription className="text-[11px]">{subtitle}</CardDescription>
      </CardHeader>
      <CardContent>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={title}>
          {[0, 25, 50, 75, 100].map((v) => {
            const y = pad.top + plotH - (v / 100) * plotH;
            return (
              <g key={v}>
                <line x1={pad.left} y1={y} x2={pad.left + plotW} y2={y} stroke={RULE} strokeWidth="1" />
                <text
                  x={pad.left - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="font-mono"
                  fontSize="10"
                  fill={MUTED}
                >
                  {v}%
                </text>
              </g>
            );
          })}

          {xLabels.map((lbl, idx) => {
            const x = pad.left + (idx / n) * plotW;
            return (
              <g key={lbl}>
                <line x1={x} y1={pad.top + plotH} x2={x} y2={pad.top + plotH + 4} stroke={MUTED} strokeWidth="1" />
                <text
                  x={x}
                  y={pad.top + plotH + 18}
                  textAnchor="middle"
                  className="font-mono"
                  fontSize="10"
                  fill={MUTED}
                >
                  {lbl}
                </text>
              </g>
            );
          })}

          {offScaleNote && (
            <g>
              <line
                x1={pad.left + plotW + 14}
                y1={pad.top}
                x2={pad.left + plotW + 14}
                y2={pad.top + plotH}
                stroke="#9ca3af"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              <text
                x={pad.left + plotW + 20}
                y={pad.top + 14}
                className="font-mono"
                fontSize="9.5"
                fill={INK}
                fontWeight="600"
              >
                0.1 Å
              </text>
              <text
                x={pad.left + plotW + 20}
                y={pad.top + 27}
                className="font-mono"
                fontSize="8.5"
                fill={MUTED}
              >
                X-ray error
              </text>
              <text
                x={pad.left + plotW + 20}
                y={pad.top + 39}
                className="font-mono"
                fontSize="8.5"
                fill={MUTED}
              >
                (off-scale →)
              </text>
            </g>
          )}

          {pathD && <path d={pathD} fill="none" stroke={CORAL} strokeWidth="2.2" />}

          {coords.map((c) => (
            <g key={c.xIdx}>
              <circle
                cx={c.x}
                cy={c.y}
                r="4.2"
                fill={c.verdict === "VERIFIED" ? CORAL : "#ffffff"}
                stroke={c.verdict === "VERIFIED" ? CORAL : INK}
                strokeWidth="2"
              />
              <text
                x={c.x}
                y={c.y - 8}
                textAnchor="middle"
                className="font-mono"
                fontSize="9"
                fill={INK}
              >
                {Math.round(c.yPct)}%
              </text>
            </g>
          ))}
        </svg>
      </CardContent>
    </Card>
  );
}

function RamachandranScatter({ metrics }: { metrics: ProteinFitnessMetrics }) {
  const W = 420;
  const H = 280;
  const pad = { top: 18, right: 18, bottom: 34, left: 44 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const toX = (phi: number) => pad.left + ((phi + 180) / 360) * plotW;
  const toY = (psi: number) => pad.top + ((180 - psi) / 360) * plotH;

  return (
    <Card className="border-[#e5e7eb] bg-white">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#171717]">
              Ramachandran φ/ψ Scatter (Original vs. Stamped)
            </CardTitle>
            <CardDescription className="text-[11px]">
              Max backbone dihedral shift: {metrics.phiPsiMaxDeltaDeg.toFixed(3)}° · Secondary structure changes:{" "}
              {metrics.secondaryStructureChanged}
            </CardDescription>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-mono text-[#6b7280]">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#171717]" /> Original
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full border-2 border-[#f97316]" /> Stamped
            </span>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Ramachandran plot">
          {[-180, -90, 0, 90, 180].map((deg) => (
            <g key={deg}>
              <line
                x1={toX(deg)}
                y1={pad.top}
                x2={toX(deg)}
                y2={pad.top + plotH}
                stroke={deg === 0 ? "#cbd5e1" : RULE}
                strokeDasharray={deg === 0 ? "3 3" : undefined}
              />
              <line
                x1={pad.left}
                y1={toY(deg)}
                x2={pad.left + plotW}
                y2={toY(deg)}
                stroke={deg === 0 ? "#cbd5e1" : RULE}
                strokeDasharray={deg === 0 ? "3 3" : undefined}
              />
              <text x={toX(deg)} y={pad.top + plotH + 14} textAnchor="middle" className="font-mono" fontSize="9.5" fill={MUTED}>
                {deg}°
              </text>
              <text x={pad.left - 6} y={toY(deg) + 3} textAnchor="end" className="font-mono" fontSize="9.5" fill={MUTED}>
                {deg}°
              </text>
            </g>
          ))}
          <text x={pad.left + plotW / 2} y={H - 4} textAnchor="middle" className="font-mono" fontSize="10" fill={INK}>
            φ (deg)
          </text>
          {metrics.ramachandranPoints.map((pt) => (
            <g key={`${pt.chainID}:${pt.resSeq}`}>
              <circle cx={toX(pt.phiOrig)} cy={toY(pt.psiOrig)} r="2.3" fill={INK} opacity="0.55" />
              <circle
                cx={toX(pt.phiStamped)}
                cy={toY(pt.psiStamped)}
                r="3.6"
                fill="none"
                stroke={CORAL}
                strokeWidth="1.1"
                opacity="0.85"
              />
            </g>
          ))}
        </svg>
      </CardContent>
    </Card>
  );
}

function BondDeltaHistogram({ metrics }: { metrics: ProteinFitnessMetrics }) {
  const W = 420;
  const H = 280;
  const pad = { top: 20, right: 18, bottom: 38, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const numBins = 6;
  const maxVal = Math.max(0.006, metrics.bondLengthMaxDelta * 1.05);
  const counts = new Array<number>(numBins).fill(0);
  for (const d of metrics.bondLengthDeltas) {
    const idx = Math.min(numBins - 1, Math.floor((d / maxVal) * numBins));
    counts[idx]++;
  }
  const maxCount = Math.max(1, ...counts);
  const barW = plotW / numBins - 8;

  return (
    <Card className="border-[#e5e7eb] bg-white">
      <CardHeader className="pb-2">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#171717]">
          Covalent Bond-Length Delta Histogram
        </CardTitle>
        <CardDescription className="text-[11px]">
          {metrics.bondLengthDeltas.length} covalent bonds checked · Max |Δd|: {metrics.bondLengthMaxDelta.toFixed(5)} Å
        </CardDescription>
      </CardHeader>
      <CardContent>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Bond-length delta histogram">
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const y = pad.top + plotH - f * plotH;
            const val = Math.round(f * maxCount);
            return (
              <g key={f}>
                <line x1={pad.left} y1={y} x2={pad.left + plotW} y2={y} stroke={RULE} />
                <text x={pad.left - 8} y={y + 3} textAnchor="end" className="font-mono" fontSize="9.5" fill={MUTED}>
                  {val}
                </text>
              </g>
            );
          })}
          {counts.map((c, i) => {
            const x = pad.left + i * (plotW / numBins) + 4;
            const h = (c / maxCount) * plotH;
            const y = pad.top + plotH - h;
            const binEnd = (((i + 1) / numBins) * maxVal).toFixed(4);
            return (
              <g key={i}>
                <rect x={x} y={y} width={barW} height={h} rx="2" fill={CORAL} opacity="0.85" />
                {c > 0 && (
                  <text x={x + barW / 2} y={y - 5} textAnchor="middle" className="font-mono" fontSize="9.5" fill={INK}>
                    {c}
                  </text>
                )}
                <text
                  x={x + barW / 2}
                  y={pad.top + plotH + 15}
                  textAnchor="middle"
                  className="font-mono"
                  fontSize="8.5"
                  fill={MUTED}
                >
                  ≤{binEnd}
                </text>
              </g>
            );
          })}
          <text x={pad.left + plotW / 2} y={H - 4} textAnchor="middle" className="font-mono" fontSize="10" fill={INK}>
            |Δ Bond Length| (Å)
          </text>
        </svg>
      </CardContent>
    </Card>
  );
}

export function MeshAnalysisTab({
  originalData,
  sourceName,
  embedResult,
  fitness,
  owner,
  secret,
  delta,
  onSendToExtract,
}: MeshAnalysisTabProps) {
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<AttackMatrixRow[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [viewerMode, setViewerMode] = useState<ViewerMode>("overlay");
  const [sortField, setSortField] = useState<SortField>("attack");
  const [sortAsc, setSortAsc] = useState<boolean>(true);

  const [usedDemoKey, setUsedDemoKey] = useState(false);
  const [activeContext, setActiveContext] = useState<{
    name: string;
    original: Structure | Mesh;
    stamped: Structure | Mesh;
    fitness: FitnessMetrics;
    owner: string;
    secret: string;
    delta: number;
  } | null>(null);

  async function handleRunMatrix() {
    setIsRunning(true);
    setError(null);
    setSelectedIdx(null);
    try {
      let orig = originalData;
      let name = sourceName;
      if (!orig) {
        const res = await fetch(SAMPLE_STRUCTURES[0].file);
        const txt = await res.text();
        orig = parsePdb(txt);
        name = "1CRN.pdb";
      }

      let stamped: Structure | Mesh;
      let fit: FitnessMetrics;
      let activeOwner = owner;
      let activeSecret = secret;
      let activeDelta = delta;
      let demo = false;

      if (embedResult && originalData) {
        stamped = embedResult.stamped;
        fit = fitness ?? compare(orig, stamped);
      } else {
        demo = true;
        activeOwner = "Demo Lab";
        activeSecret = "helixsign-demo-key";
        activeDelta = DEFAULT_QIM_DELTA;
        const emb = await embed(orig, { owner: activeOwner, secret: activeSecret, delta: activeDelta });
        stamped = emb.stamped;
        fit = compare(orig, stamped);
      }

      const matrix = await runAttackMatrix(stamped, orig, {
        owner: activeOwner,
        secret: activeSecret,
        delta: activeDelta,
      });

      setUsedDemoKey(demo);
      setActiveContext({
        name,
        original: orig,
        stamped,
        fitness: fit,
        owner: activeOwner,
        secret: activeSecret,
        delta: activeDelta,
      });
      setRows(matrix);
      if (matrix.length > 0) setSelectedIdx(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run attack matrix.");
    } finally {
      setIsRunning(false);
    }
  }

  const sortedRows = useMemo(() => {
    const indexed = rows.map((row, idx) => ({ row, idx }));
    indexed.sort((a, b) => {
      const ra = a.row;
      const rb = b.row;
      let cmp = 0;
      if (sortField === "attack") cmp = ra.attack.localeCompare(rb.attack);
      else if (sortField === "mode") cmp = ra.mode.localeCompare(rb.mode);
      else if (sortField === "verdict") cmp = ra.verdict.localeCompare(rb.verdict);
      else if (sortField === "bitErrorRate") cmp = ra.bitErrorRate - rb.bitErrorRate;
      else if (sortField === "confidence") cmp = ra.confidence - rb.confidence;
      else if (sortField === "rmsdOfAttack") cmp = ra.rmsdOfAttack - rb.rmsdOfAttack;
      return sortAsc ? cmp : -cmp;
    });
    return indexed;
  }, [rows, sortField, sortAsc]);

  function toggleSort(field: SortField) {
    if (sortField === field) setSortAsc((v) => !v);
    else {
      setSortField(field);
      setSortAsc(true);
    }
  }

  const noiseRows = useMemo(() => rows.filter((r) => r.attack === "gaussianNoise"), [rows]);
  const cropRows = useMemo(() => rows.filter((r) => r.attack === "cropFraction"), [rows]);
  const selectedRow = selectedIdx !== null ? rows[selectedIdx] ?? null : null;
  const verifiedCount = rows.filter((r) => r.verdict === "VERIFIED").length;

  return (
    <div className="space-y-6">
      {/* Control Banner */}
      <Card className="border-[#e5e7eb] bg-white">
        <CardContent className="pt-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-semibold text-[#171717]">Attack &amp; Structural Fitness Lab</h2>
              {usedDemoKey && activeContext && (
                <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-medium">
                  Auto-stamped with demo key ({activeContext.owner})
                </span>
              )}
              {!usedDemoKey && activeContext && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-medium">
                  Using stamped {activeContext.name}
                </span>
              )}
            </div>
            <p className="text-xs text-[#6b7280]">
              Runs seeded rigid transforms, Gaussian noise sweeps, atom cropping, format round-trips, and overwrite attacks.
            </p>
          </div>
          <Button
            onClick={handleRunMatrix}
            disabled={isRunning}
            className="bg-[#f97316] hover:bg-[#ea580c] text-white h-9 text-xs gap-1.5"
          >
            {isRunning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {isRunning ? "Running Matrix..." : rows.length > 0 ? "Re-run Attack Matrix" : "Run Attack Matrix"}
          </Button>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-md bg-red-50 border border-red-200 p-3 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {rows.length === 0 ? (
        <Card className="border-[#e5e7eb] bg-white">
          <CardContent className="py-12">
            <EmptyState
              title="No attack matrix results yet"
              description="Click Run Attack Matrix above to evaluate the stamped structure (or auto-stamp the active sample with a demo key)."
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <MetricCard title="Attacks Survived" value={`${verifiedCount} / ${rows.length}`} subtext="MAC + payload verified" />
            <MetricCard
              title="Active Δ Step"
              value={`${(activeContext?.delta ?? delta).toFixed(3)} Å`}
              subtext="QIM lattice spacing"
            />
            <MetricCard
              title="Watermark RMSD"
              value={`${(activeContext?.fitness.kind === "protein" ? activeContext.fitness.rmsdAll : activeContext?.fitness.vertexRmsd ?? 0).toFixed(5)} Å`}
              subtext="Original vs. stamped"
            />
            <MetricCard
              title="Max Displacement"
              value={`${(activeContext?.fitness.maxDisplacement ?? 0).toFixed(5)} Å`}
              subtext="Bounded by Δ/2"
            />
          </div>

          {/* Two Sweep Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SvgLineChart
              title="Verification Confidence vs. Gaussian Noise (σ)"
              subtitle="Blind decoding under per-atom Gaussian jitter (Å); QIM breaks once σ approaches Δ/2"
              xLabels={noiseRows.map((r) => r.params.replace("sigma=", ""))}
              points={noiseRows.map((r, i) => ({
                xIdx: i,
                yPct: r.confidence * 100,
                verdict: r.verdict,
              }))}
              offScaleNote="0.1 A"
            />
            <SvgLineChart
              title="Verification Confidence vs. Fraction Deleted"
              subtitle="Aligned decoding with majority voting across redundant carriers"
              xLabels={cropRows.map((r) => `${Math.round(Number(r.params.replace("p=", "")) * 100)}%`)}
              points={cropRows.map((r, i) => ({
                xIdx: i,
                yPct: r.confidence * 100,
                verdict: r.verdict,
              }))}
            />
          </div>

          {/* Sortable Results Table */}
          <Card className="border-[#e5e7eb] bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#171717]">
                Attack Matrix Results (Click any row to inspect 3D overlay)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#f9fafb] border-y border-[#e5e7eb] text-[11px] text-[#6b7280]">
                  <tr>
                    {(
                      [
                        ["attack", "Attack"],
                        ["mode", "Mode"],
                        ["verdict", "Verdict"],
                        ["bitErrorRate", "BER"],
                        ["confidence", "Confidence"],
                        ["rmsdOfAttack", "Attack RMSD"],
                      ] as Array<[SortField, string]>
                    ).map(([field, label]) => (
                      <th key={field} className="px-3 py-2 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort(field)}
                          className="inline-flex items-center gap-1 hover:text-[#171717]"
                        >
                          {label}
                          <ArrowDownUp className="w-3 h-3" />
                        </button>
                      </th>
                    ))}
                    <th className="px-3 py-2 font-medium">Outcome / Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7eb]">
                  {sortedRows.map(({ row, idx }) => {
                    const isSelected = selectedIdx === idx;
                    return (
                      <tr
                        key={`${row.attack}-${row.params}`}
                        onClick={() => setSelectedIdx(idx)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? "bg-[#fff7ed]" : "hover:bg-[#f9fafb]"
                        }`}
                      >
                        <td className="px-3 py-2">
                          <div className="font-mono font-medium text-[#171717]">{row.attack}</div>
                          <div className="text-[11px] text-[#6b7280] font-mono">{row.params}</div>
                        </td>
                        <td className="px-3 py-2 font-mono text-[#6b7280]">{row.mode}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              row.verdict === "VERIFIED"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : row.verdict === "TAMPERED"
                                ? "bg-amber-50 text-amber-800 border border-amber-200"
                                : "bg-neutral-100 text-neutral-700 border border-neutral-200"
                            }`}
                          >
                            {row.verdict === "VERIFIED" ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <ShieldAlert className="w-3 h-3" />
                            )}
                            {row.verdict}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-[#171717]">
                          {(row.bitErrorRate * 100).toFixed(1)}%
                        </td>
                        <td className="px-3 py-2 font-mono text-[#171717]">
                          {(row.confidence * 100).toFixed(1)}%
                        </td>
                        <td className="px-3 py-2 font-mono text-[#171717]">
                          {row.rmsdOfAttack.toFixed(4)} Å
                        </td>
                        <td className="px-3 py-2 text-[11px] text-[#6b7280] max-w-xs">
                          {row.reason}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Selected Row Overlay Viewer + Send to Extract */}
          {selectedRow && activeContext && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#e5e7eb] rounded-lg px-4 py-2.5">
                <div className="text-xs">
                  <span className="font-semibold text-[#171717]">
                    Overlay: Stamped vs. {selectedRow.attack} ({selectedRow.params})
                  </span>
                  <span className="ml-2 text-[#6b7280]">
                    Attack RMSD {selectedRow.rmsdOfAttack.toFixed(4)} Å
                  </span>
                </div>
                <Button
                  size="sm"
                  onClick={() =>
                    onSendToExtract(
                      `${activeContext.name} [${selectedRow.attack}]`,
                      selectedRow.attacked,
                      activeContext.original,
                      activeContext.owner,
                      activeContext.secret,
                      activeContext.delta,
                    )
                  }
                  className="bg-[#f97316] hover:bg-[#ea580c] text-white h-8 text-xs gap-1.5"
                >
                  Send to Extract tab
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
              <StructureViewer
                structure={isStructure(activeContext.stamped) ? activeContext.stamped : null}
                mesh={!isStructure(activeContext.stamped) ? activeContext.stamped : null}
                comparison={selectedRow.attacked}
                mode={viewerMode}
                onModeChange={setViewerMode}
              />
            </div>
          )}

          {/* Fitness Panel */}
          {activeContext?.fitness.kind === "protein" ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <RamachandranScatter metrics={activeContext.fitness} />
              <BondDeltaHistogram metrics={activeContext.fitness} />
            </div>
          ) : activeContext?.fitness.kind === "mesh" ? (
            <Card className="border-[#e5e7eb] bg-white">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#171717]">
                  Mesh Geometric Fitness
                </CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <MetricCard title="Vertex RMSD" value={`${activeContext.fitness.vertexRmsd.toFixed(5)}`} />
                <MetricCard
                  title="Surface Area Δ"
                  value={`${Math.abs(activeContext.fitness.surfaceAreaAfter - activeContext.fitness.surfaceAreaBefore).toFixed(4)}`}
                />
                <MetricCard
                  title="Volume Δ"
                  value={`${Math.abs(activeContext.fitness.volumeAfter - activeContext.fitness.volumeBefore).toFixed(4)}`}
                />
                <MetricCard title="Max Normal Δ" value={`${activeContext.fitness.maxNormalAngleDeg.toFixed(3)}°`} />
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}
