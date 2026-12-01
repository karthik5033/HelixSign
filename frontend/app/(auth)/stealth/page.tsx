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
import { EyeOff, RefreshCw, ArrowRight } from "lucide-react";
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
          description="Stamp a coding sequence first to evaluate its k-mer XGBoost and 1D-CNN detector scores against a naive baseline."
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
  const helixAuc = result?.helixSign?.aucScore;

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
            Stealth Evaluation (Detector Comparison)
          </h1>
          <p className="text-sm text-[#6b7280] mt-1">
            Compare synthetic-detection probability on <strong>{construct.geneName}</strong> against a naive watermark baseline. Target score is near 0.50 (indistinguishable from natural DNA).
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

      {errorMsg && (
        <div className="p-3 rounded-lg border border-[#f97316] bg-[#fff7ed] text-xs text-[#171717]">
          {errorMsg}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-5">
            <span className="text-xs text-[#6b7280] block">k-mer XGBoost Score (Stamped)</span>
            <span className="text-2xl font-semibold font-mono text-[#171717] mt-1 block">
              {kmerStamped !== undefined ? kmerStamped.toFixed(3) : "—"}
            </span>
            <span className="text-xs text-[#6b7280] mt-1 block">
              {kmerWildtype !== undefined ? `WT: ${kmerWildtype.toFixed(3)} · ` : ""}
              {kmerNaive !== undefined ? `Naive: ${kmerNaive.toFixed(3)}` : "Awaiting run"}
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <span className="text-xs text-[#6b7280] block">1D-CNN Score (Stamped)</span>
            <span className="text-2xl font-semibold font-mono text-[#171717] mt-1 block">
              {cnnStamped !== undefined ? cnnStamped.toFixed(3) : "—"}
            </span>
            <span className="text-xs text-[#6b7280] mt-1 block">
              {cnnWildtype !== undefined ? `WT: ${cnnWildtype.toFixed(3)} · ` : ""}
              {cnnNaive !== undefined ? `Naive: ${cnnNaive.toFixed(3)}` : "Awaiting run"}
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <span className="text-xs text-[#6b7280] block">Measured Stealth AUC (vs. Wildtype)</span>
            <span className="text-2xl font-semibold font-mono text-[#f97316] mt-1 block">
              {helixAuc !== undefined ? helixAuc.toFixed(3) : "—"}
            </span>
            <span className="text-xs text-[#6b7280] mt-1 block">
              Target ≈ 0.500 (indistinguishable from WT)
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Comparison Bar Chart */}
      <Card>
        <CardHeader className="pb-3 border-b border-[#e5e7eb]">
          <CardTitle className="text-sm">Detection Probability: Wildtype vs. HelixSign Stamped vs. Naive Baseline</CardTitle>
          <CardDescription className="text-xs">
            Stealth succeeds when HelixSign Stamped matches Wildtype closely while Naive Baseline spikes toward 1.00.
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
                <ReferenceLine y={0.5} stroke="#f97316" strokeDasharray="4 4" label={{ value: "0.50 Chance", fill: "#f97316", fontSize: 11, position: "right" }} />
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
    </div>
  );
}
