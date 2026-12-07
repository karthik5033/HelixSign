"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, BarChart3, Dna, ShieldAlert } from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface DetectorMetric {
  informedAuc: number;
  informedStd: number | null;
  uninformedAucBest: number;
}

interface BenchmarkScheme {
  scheme: string;
  label: string;
  description: string;
  kmer: DetectorMetric;
  cnn: DetectorMetric;
}

interface FrontierPoint {
  carrierSites: number;
  informedAuc: number;
  slackBits: number;
}

interface BenchmarkData {
  generated: string;
  source: string;
  threatModel: string;
  corpus: {
    host: string;
    trainGenes: number;
    testGenes: number;
    seeds: number[];
    partitioning: string;
  };
  detectors: Array<{ id: string; label: string }>;
  schemes: BenchmarkScheme[];
  capacityStealthFrontier: {
    note: string;
    bitsPerSiteApprox: number;
    points: FrontierPoint[];
  };
  caveats: string[];
}

function formatAucWithStd(metric: DetectorMetric): string {
  const base = metric.informedAuc.toFixed(4);
  if (metric.informedStd !== null && metric.informedStd !== undefined) {
    return `${base} ± ${metric.informedStd.toFixed(4)}`;
  }
  return base;
}

export default function BenchmarkPage() {
  const [data, setData] = useState<BenchmarkData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Steganalysis benchmark | HelixSign";
    let active = true;
    fetch("/benchmark.json")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<BenchmarkData>;
      })
      .then((json) => {
        if (active) {
          setData(json);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load /benchmark.json");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // SVG chart dimensions and fixed y-axis [0.4, 1.0]
  const chartW = 640;
  const chartH = 260;
  const padL = 60;
  const padR = 28;
  const padT = 24;
  const padB = 44;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const yMin = 0.4;
  const yMax = 1.0;
  const yTicks = [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];

  const yPos = (auc: number) => {
    const clamped = Math.max(yMin, Math.min(yMax, auc));
    return padT + ((yMax - clamped) / (yMax - yMin)) * plotH;
  };

  const frontierPoints = data?.capacityStealthFrontier?.points ?? [];
  const maxSites = frontierPoints.length > 0 ? Math.max(...frontierPoints.map((p) => p.carrierSites)) : 128;
  const xMaxDomain = maxSites * 1.08;
  const xPos = (sites: number) => padL + (sites / xMaxDomain) * plotW;

  const linePath = frontierPoints
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${xPos(pt.carrierSites).toFixed(1)} ${yPos(pt.informedAuc).toFixed(1)}`)
    .join(" ");

  return (
    <div className="min-h-screen bg-[#ffffff] text-[#171717] flex flex-col font-sans">
      <header className="sticky top-0 z-30 w-full border-b border-[#e5e7eb] bg-[#ffffff]">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <AppLogo size="md" />
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/architecture" className="text-xs font-medium text-[#6b7280] hover:text-[#171717]">
              Architecture
            </Link>
            <Link href="/docs" className="text-xs font-medium text-[#6b7280] hover:text-[#171717]">
              Docs
            </Link>
            <Link href="/stealth" className="text-xs font-medium text-[#6b7280] hover:text-[#171717]">
              Stealth Check
            </Link>
            <Link href="/stamp">
              <Button size="sm" className="h-8 text-xs gap-1.5">
                <Dna className="w-3.5 h-3.5" strokeWidth={1.5} />
                Open Workspace
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto w-full px-6 py-10 space-y-8">
        <div className="space-y-2 border-b border-[#e5e7eb] pb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-[#f97316] flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5" />
              Empirical Evaluation
            </p>
            {data?.generated && (
              <span className="text-[11px] font-mono text-[#6b7280] bg-[#fafafa] border border-[#e5e7eb] px-2.5 py-0.5 rounded">
                Generated {data.generated} · Source: /benchmark.json
              </span>
            )}
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-[#171717]">
            Steganalysis benchmark
          </h1>
          <p className="text-sm text-[#6b7280] max-w-3xl">
            Corpus-level detector AUCs measured under the informed-warden threat model, paired with the capacity-versus-stealth frontier for the distribution-preserving embedder (DPE).
          </p>
        </div>

        {loading && (
          <Card>
            <CardContent className="p-8 text-center text-xs font-mono text-[#6b7280]">
              Loading /benchmark.json...
            </CardContent>
          </Card>
        )}

        {error && (
          <Card className="border-[#f97316] bg-[#fff7ed]">
            <CardContent className="p-6 text-xs text-[#171717]">
              Failed to load benchmark data: {error}
            </CardContent>
          </Card>
        )}

        {data && (
          <>
            {/* Threat Model & Corpus */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <Card className="lg:col-span-7">
                <CardHeader className="pb-3 border-b border-[#e5e7eb]">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-[#f97316]" strokeWidth={1.5} />
                    Threat Model (Informed Warden)
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4 space-y-3">
                  <p className="text-sm text-[#171717] leading-relaxed">{data.threatModel}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {data.detectors.map((d) => (
                      <span
                        key={d.id}
                        className="text-[11px] font-mono px-2.5 py-1 rounded-md border border-[#e5e7eb] bg-[#fafafa] text-[#171717]"
                      >
                        Detector: {d.label}
                      </span>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="lg:col-span-5">
                <CardHeader className="pb-3 border-b border-[#e5e7eb]">
                  <CardTitle className="text-sm">Evaluation Corpus</CardTitle>
                </CardHeader>
                <CardContent className="pt-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between py-1 border-b border-[#e5e7eb]">
                    <span className="text-[#6b7280]">Host Organism</span>
                    <span className="font-mono font-medium text-[#171717] italic">{data.corpus.host}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-[#e5e7eb]">
                    <span className="text-[#6b7280]">Train Genes</span>
                    <span className="font-mono font-medium text-[#171717]">{data.corpus.trainGenes.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-[#e5e7eb]">
                    <span className="text-[#6b7280]">Test Genes</span>
                    <span className="font-mono font-medium text-[#171717]">{data.corpus.testGenes.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-[#e5e7eb]">
                    <span className="text-[#6b7280]">Seeds</span>
                    <span className="font-mono font-medium text-[#171717]">{data.corpus.seeds.join(", ")}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-1">
                    <span className="text-[#6b7280] shrink-0">Partitioning</span>
                    <span className="font-mono text-[#171717] text-right">{data.corpus.partitioning}</span>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Schemes Table */}
            <Card>
              <CardHeader className="pb-3 border-b border-[#e5e7eb]">
                <CardTitle className="text-sm">Scheme Detectability Comparison (ROC-AUC)</CardTitle>
                <CardDescription className="text-xs">
                  Informed-warden detectors are trained and evaluated on the same scheme with disjoint genes and a different key.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-[#fafafa]">
                      <TableHead className="text-xs font-mono">Scheme</TableHead>
                      <TableHead className="text-xs font-mono">Description</TableHead>
                      <TableHead className="text-xs font-mono text-right whitespace-nowrap">
                        Informed k-mer AUC
                      </TableHead>
                      <TableHead className="text-xs font-mono text-right whitespace-nowrap">
                        Informed CNN AUC
                      </TableHead>
                      <TableHead className="text-xs font-mono text-right bg-[#f4f4f5] text-[#6b7280]">
                        mis-specified (detector trained on a different scheme)
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.schemes.map((scheme) => (
                      <TableRow key={scheme.scheme}>
                        <TableCell className="text-xs font-semibold text-[#171717] align-top whitespace-nowrap">
                          {scheme.label}
                        </TableCell>
                        <TableCell className="text-xs text-[#6b7280] align-top max-w-sm">
                          {scheme.description}
                        </TableCell>
                        <TableCell className="text-xs font-mono font-semibold text-[#171717] text-right align-top whitespace-nowrap">
                          {formatAucWithStd(scheme.kmer)}
                        </TableCell>
                        <TableCell className="text-xs font-mono font-semibold text-[#171717] text-right align-top whitespace-nowrap">
                          {formatAucWithStd(scheme.cnn)}
                        </TableCell>
                        <TableCell className="text-xs font-mono text-[#9ca3af] text-right align-top bg-[#fafafa] whitespace-nowrap">
                          <div>k-mer: {scheme.kmer.uninformedAucBest.toFixed(4)}</div>
                          <div>CNN: {scheme.cnn.uninformedAucBest.toFixed(4)}</div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Capacity vs Stealth Frontier */}
            <Card>
              <CardHeader className="pb-3 border-b border-[#e5e7eb]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sm">Capacity vs. Stealth Frontier (Codon-Context DPE)</CardTitle>
                  <span className="text-[11px] font-mono text-[#6b7280] bg-[#fafafa] border border-[#e5e7eb] px-2 py-0.5 rounded">
                    ~{data.capacityStealthFrontier.bitsPerSiteApprox} bits/site
                  </span>
                </div>
                <CardDescription className="text-xs mt-1">
                  {data.capacityStealthFrontier.note}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-6 space-y-6">
                {/* Inline SVG Line Chart */}
                <div className="rounded-xl border border-[#e5e7eb] bg-[#fafafa] p-4 overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${chartW} ${chartH}`}
                    className="w-full max-w-3xl mx-auto h-auto select-none"
                    role="img"
                    aria-label="Capacity vs stealth frontier chart showing informed k-mer AUC against carrier sites"
                  >
                    {/* Horizontal gridlines & Y ticks */}
                    {yTicks.map((tick) => {
                      const y = yPos(tick);
                      const isCoinFlip = tick === 0.5;
                      return (
                        <g key={tick}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={chartW - padR}
                            y2={y}
                            stroke={isCoinFlip ? "#f97316" : "#e5e7eb"}
                            strokeWidth={isCoinFlip ? 1.4 : 1}
                            strokeDasharray={isCoinFlip ? "5 4" : undefined}
                          />
                          <text
                            x={padL - 8}
                            y={y + 3.5}
                            textAnchor="end"
                            fill={isCoinFlip ? "#f97316" : "#6b7280"}
                            fontSize="10"
                            fontFamily="monospace"
                          >
                            {tick.toFixed(1)}
                          </text>
                        </g>
                      );
                    })}

                    {/* Coin flip label */}
                    <text
                      x={chartW - padR - 4}
                      y={yPos(0.5) - 6}
                      textAnchor="end"
                      fill="#f97316"
                      fontSize="10"
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      coin flip
                    </text>

                    {/* Axes */}
                    <line x1={padL} y1={padT} x2={padL} y2={chartH - padB} stroke="#9ca3af" strokeWidth="1.2" />
                    <line
                      x1={padL}
                      y1={chartH - padB}
                      x2={chartW - padR}
                      y2={chartH - padB}
                      stroke="#9ca3af"
                      strokeWidth="1.2"
                    />

                    {/* Y Axis label */}
                    <text
                      x={16}
                      y={padT + plotH / 2}
                      textAnchor="middle"
                      fill="#6b7280"
                      fontSize="10"
                      fontFamily="monospace"
                      transform={`rotate(-90 16 ${padT + plotH / 2})`}
                    >
                      informedAuc
                    </text>

                    {/* X Axis label */}
                    <text
                      x={padL + plotW / 2}
                      y={chartH - 6}
                      textAnchor="middle"
                      fill="#6b7280"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      carrierSites
                    </text>

                    {/* Frontier Line */}
                    {linePath && (
                      <path
                        d={linePath}
                        fill="none"
                        stroke="#171717"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {/* Points, x-ticks, and value labels */}
                    {frontierPoints.map((pt, idx) => {
                      const cx = xPos(pt.carrierSites);
                      const cy = yPos(pt.informedAuc);
                      const labelDy = idx === 0 ? 15 : -10;
                      return (
                        <g key={pt.carrierSites}>
                          <line
                            x1={cx}
                            y1={chartH - padB}
                            x2={cx}
                            y2={chartH - padB + 4}
                            stroke="#9ca3af"
                            strokeWidth="1"
                          />
                          <text
                            x={cx}
                            y={chartH - padB + 16}
                            textAnchor="middle"
                            fill="#6b7280"
                            fontSize="10"
                            fontFamily="monospace"
                          >
                            {pt.carrierSites}
                          </text>
                          <circle cx={cx} cy={cy} r="4.5" fill="#f97316" stroke="#ffffff" strokeWidth="1.5" />
                          <text
                            x={cx}
                            y={cy + labelDy}
                            textAnchor="middle"
                            fill="#171717"
                            fontSize="10"
                            fontFamily="monospace"
                            fontWeight="bold"
                          >
                            {pt.informedAuc.toFixed(4)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Frontier Data Table */}
                <div className="rounded-xl border border-[#e5e7eb] overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-[#fafafa]">
                        <TableHead className="text-xs font-mono">Carrier Sites</TableHead>
                        <TableHead className="text-xs font-mono text-right">Informed k-mer AUC</TableHead>
                        <TableHead className="text-xs font-mono text-right">Slack Bits</TableHead>
                        <TableHead className="text-xs font-mono text-right">
                          Approx. Bits (~{data.capacityStealthFrontier.bitsPerSiteApprox}/site)
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {frontierPoints.map((pt) => (
                        <TableRow key={pt.carrierSites}>
                          <TableCell className="text-xs font-mono font-semibold text-[#171717]">
                            {pt.carrierSites}
                          </TableCell>
                          <TableCell className="text-xs font-mono text-right font-semibold text-[#171717]">
                            {pt.informedAuc.toFixed(4)}
                          </TableCell>
                          <TableCell className="text-xs font-mono text-right text-[#6b7280]">
                            {pt.slackBits}
                          </TableCell>
                          <TableCell className="text-xs font-mono text-right text-[#6b7280]">
                            ~{Math.round(pt.carrierSites * data.capacityStealthFrontier.bitsPerSiteApprox)} bits
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            {/* Visible Caveats */}
            <Card className="border-[#f97316]/50 bg-[#fff7ed]">
              <CardHeader className="pb-3 border-b border-[#f97316]/20">
                <CardTitle className="text-sm flex items-center gap-2 text-[#171717]">
                  <AlertTriangle className="w-4 h-4 text-[#f97316]" strokeWidth={1.75} />
                  Methodological Caveats &amp; Scope Limits
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <ul className="space-y-2 text-xs text-[#171717] list-disc pl-5 leading-relaxed">
                  {data.caveats.map((caveat, i) => (
                    <li key={i}>{caveat}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <div className="flex justify-end gap-3">
              <Link href="/stealth">
                <Button variant="outline" className="gap-2 text-xs">
                  Go to Sequence Stealth Check <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
              <Link href="/stamp">
                <Button className="gap-2 text-xs">
                  Open Stamp Studio <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
