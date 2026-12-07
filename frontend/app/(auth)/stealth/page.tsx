"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Legend,
} from "recharts";
import { EyeOff, RefreshCw, ArrowRight, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { EmptyConstructState } from "@/components/shared/EmptyConstructState";
import { useConstruct } from "@/lib/ConstructContext";
import { runStealthCheck, type StealthResult } from "@/lib/mlPipelineClient";

export default function StealthPage() {
  const { construct, hasActiveConstruct } = useConstruct();
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<StealthResult | null>(construct.stealthResult || null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (construct.stealthResult) {
      setResult(construct.stealthResult);
    }
  }, [construct.stealthResult]);

  const handleRunCheck = async () => {
    if (!construct.sequence) return;
    setIsRunning(true);
    setErrorMsg(null);
    try {
      const res = await runStealthCheck(construct.sequence, construct.originalSequence);
      setResult(res);
    } catch (err: any) {
      setErrorMsg(err?.message || "Stealth check failed.");
    } finally {
      setIsRunning(false);
    }
  };

  useEffect(() => {
    if (construct.sequence && !construct.stealthResult && !result && !isRunning) {
      void handleRunCheck();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [construct.sequence]);

  if (!hasActiveConstruct || !construct.sequence) {
    return (
      <div className="p-6 max-w-5xl mx-auto w-full">
        <EmptyConstructState
          title="No Stamped Sequence Loaded"
          description="Stamp a coding sequence first to evaluate its k-mer XGBoost and 1D-CNN detector probabilities against a naive baseline."
          icon={EyeOff}
        />
      </div>
    );
  }

  const kmerStamped = result?.helixSign?.kmerDetectorProb ?? result?.kmerProbability;
  const cnnStamped = result?.helixSign?.cnnDetectorProb ?? result?.cnnProbability;
  const kmerNaive = result?.naiveTag?.kmerDetectorProb;
  const cnnNaive = result?.naiveTag?.cnnDetectorProb;
  const kmerWildtype = result?.wildtype?.kmerDetectorProb;
  const cnnWildtype = result?.wildtype?.cnnDetectorProb;

  const isStub = result?.scoreSource === "synthetic-stub";
  const activeEmbedder = result?.benchmark?.activeEmbedder;
  const activeEmbedderInformedKmerAuc = result?.benchmark?.activeEmbedderInformedKmerAuc;

  const chartData = result
    ? [
        {
          name: "k-mer XGBoost Detector",
          ...(kmerWildtype !== undefined ? { Wildtype: parseFloat(kmerWildtype.toFixed(3)) } : {}),
          ...(kmerStamped !== undefined ? { "HelixSign Stamped": parseFloat(kmerStamped.toFixed(3)) } : {}),
          ...(kmerNaive !== undefined ? { "Naive Baseline": parseFloat(kmerNaive.toFixed(3)) } : {}),
        },
        {
          name: "1D-CNN Detector",
          ...(cnnWildtype !== undefined ? { Wildtype: parseFloat(cnnWildtype.toFixed(3)) } : {}),
          ...(cnnStamped !== undefined ? { "HelixSign Stamped": parseFloat(cnnStamped.toFixed(3)) } : {}),
          ...(cnnNaive !== undefined ? { "Naive Baseline": parseFloat(cnnNaive.toFixed(3)) } : {}),
        },
      ]
    : [];

  return (
    <div className="p-6 max-w-6xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#e5e7eb] pb-4">
        <div>
          <p className="text-xs font-medium text-[#f97316] mb-1">Step 3 of 5</p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">
            Stealth Evaluation (Detector Probabilities)
          </h1>
          <p className="text-sm text-[#6b7280] mt-1">
            Per-sequence detector probabilities on <strong>{construct.geneName}</strong> compared with a naive baseline, alongside corpus-level detectability under the informed-warden model.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button onClick={handleRunCheck} disabled={isRunning} size="sm" className="gap-1.5 text-xs whitespace-nowrap shrink-0">
            {isRunning ? <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" /> : <EyeOff className="w-3.5 h-3.5 shrink-0" />}
            Re-run Detectors
          </Button>
          <Link href="/stress" className="shrink-0">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs whitespace-nowrap shrink-0">
              Next: Stress &amp; Attacks <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {isStub && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-[#f97316] bg-[#fff7ed] text-xs text-[#171717] flex items-start gap-3"
        >
          <AlertTriangle className="w-4 h-4 text-[#f97316] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">
              Synthetic Stub Probabilities Active (scoreSource: synthetic-stub)
            </p>
            <p className="text-[#6b7280] leading-relaxed">
              No ML detector service is currently attached, so the per-sequence detector scores shown below are deterministic hash-derived placeholders. They are not measurements. Attach the FastAPI ML service to score individual sequences with the trained k-mer and 1D-CNN detectors, or inspect the frozen{" "}
              <Link href="/benchmark" className="text-[#f97316] font-medium underline">
                Steganalysis benchmark
              </Link>{" "}
              for real corpus measurements.
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-lg border border-[#f97316] bg-[#fff7ed] text-xs text-[#171717]">
          {errorMsg}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-5">
            <span className="text-xs text-[#6b7280] block">k-mer XGBoost Probability (Stamped)</span>
            <span className="text-2xl font-semibold font-mono text-[#171717] mt-1 block">
              {kmerStamped !== undefined ? `${(kmerStamped * 100).toFixed(1)}% (${kmerStamped.toFixed(3)})` : "—"}
            </span>
            <span className="text-xs text-[#6b7280] mt-1 block">
              {kmerWildtype !== undefined ? `WT prob: ${kmerWildtype.toFixed(3)} · ` : ""}
              {kmerNaive !== undefined ? `Naive prob: ${kmerNaive.toFixed(3)}` : "Awaiting run"}
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <span className="text-xs text-[#6b7280] block">1D-CNN Probability (Stamped)</span>
            <span className="text-2xl font-semibold font-mono text-[#171717] mt-1 block">
              {cnnStamped !== undefined ? `${(cnnStamped * 100).toFixed(1)}% (${cnnStamped.toFixed(3)})` : "—"}
            </span>
            <span className="text-xs text-[#6b7280] mt-1 block">
              {cnnWildtype !== undefined ? `WT prob: ${cnnWildtype.toFixed(3)} · ` : ""}
              {cnnNaive !== undefined ? `Naive prob: ${cnnNaive.toFixed(3)}` : "Awaiting run"}
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <span className="text-xs text-[#6b7280] block">
              Corpus-Level Detectability (Active Embedder{activeEmbedder ? `: ${activeEmbedder}` : ""})
            </span>
            <span className="text-2xl font-semibold font-mono text-[#f97316] mt-1 block">
              {activeEmbedderInformedKmerAuc != null ? activeEmbedderInformedKmerAuc.toFixed(4) : "—"}
            </span>
            <span className="text-xs text-[#6b7280] mt-1 block">
              Informed-warden k-mer AUC ·{" "}
              <Link href="/benchmark" className="text-[#f97316] font-medium underline hover:text-[#ea580c]">
                Full benchmark &rarr;
              </Link>
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Comparison Bar Chart */}
      <Card>
        <CardHeader className="pb-3 border-b border-[#e5e7eb]">
          <CardTitle className="text-sm">
            Per-Sequence Detector Probability: Wildtype vs. HelixSign Stamped vs. Naive Baseline
          </CardTitle>
          <CardDescription className="text-xs">
            Detector output probabilities (0.0 to 1.0) on this construct. AUC is a corpus-level metric reported separately on the{" "}
            <Link href="/benchmark" className="text-[#f97316] underline">
              benchmark page
            </Link>
            .
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="name" stroke="#6b7280" fontSize={12} tickLine={false} />
                <YAxis stroke="#6b7280" fontSize={12} tickLine={false} domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1.0]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#ffffff",
                    border: "1px solid #e5e7eb",
                    borderRadius: "8px",
                    fontSize: "12px",
                    fontFamily: "monospace",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <ReferenceLine y={0.5} stroke="#f97316" strokeDasharray="4 4" label={{ value: "50% prob", fill: "#f97316", fontSize: 11, position: "right" }} />
                {kmerWildtype !== undefined && (
                  <Bar dataKey="Wildtype" fill="#f97316" radius={[6, 6, 0, 0]} maxBarSize={56} />
                )}
                <Bar dataKey="HelixSign Stamped" fill="#171717" radius={[6, 6, 0, 0]} maxBarSize={56} />
                <Bar dataKey="Naive Baseline" fill="#d4d4d8" radius={[6, 6, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Corpus Benchmark Context */}
      {result?.benchmark && (
        <Card>
          <CardHeader className="pb-3 border-b border-[#e5e7eb] flex flex-row items-center justify-between gap-4">
            <div>
              <CardTitle className="text-sm">Corpus-Level Informed-Warden Context</CardTitle>
              <CardDescription className="text-xs mt-1">
                {result.benchmark.threatModel}
              </CardDescription>
            </div>
            <Link href="/benchmark" className="shrink-0">
              <Button variant="outline" size="sm" className="text-xs gap-1.5 whitespace-nowrap">
                View Full Benchmark <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="pt-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {result.benchmark.schemes.map((s) => (
                <div
                  key={s.scheme}
                  className={`p-3.5 rounded-lg border ${
                    s.scheme === result.benchmark?.activeEmbedder
                      ? "border-[#f97316] bg-[#fff7ed]"
                      : "border-[#e5e7eb] bg-[#fafafa]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#171717]">{s.label}</span>
                    {s.scheme === result.benchmark?.activeEmbedder && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#ffffff] border border-[#f97316] text-[#f97316]">
                        Active Embedder
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-4 font-mono text-[11px] text-[#6b7280]">
                    <span>
                      Informed k-mer AUC:{" "}
                      <strong className="text-[#171717]">{s.informedKmerAuc.toFixed(4)}</strong>
                    </span>
                    <span>
                      Informed CNN AUC:{" "}
                      <strong className="text-[#171717]">{s.informedCnnAuc.toFixed(4)}</strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>
            {result.benchmark.caveats?.length > 0 && (
              <ul className="space-y-1 text-[#6b7280] list-disc pl-5">
                {result.benchmark.caveats.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
