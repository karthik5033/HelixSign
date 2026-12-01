"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Activity, RefreshCw, ArrowRight, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { EmptyConstructState } from "@/components/shared/EmptyConstructState";
import { useConstruct } from "@/lib/ConstructContext";
import {
  runStressTest,
  runAttackSimulation,
  type StressResult,
  type AttackResult,
} from "@/lib/mlPipelineClient";

type AttackVectorId =
  | "random_mutation"
  | "resynonymize_fraction"
  | "shuffle_synonymous"
  | "trim_ends"
  | "delete_block";

const ATTACK_OPTIONS: Array<{
  id: AttackVectorId;
  label: string;
  desc: string;
}> = [
  { id: "random_mutation", label: "Random Point Mutation", desc: "Random base substitutions across the CDS." },
  { id: "resynonymize_fraction", label: "Synonymous Codon Recoding", desc: "Re-randomizes synonymous codons without changing protein." },
  { id: "shuffle_synonymous", label: "Synonymous Codon Shuffle", desc: "Permutes degenerate codons across matching amino acids." },
  { id: "trim_ends", label: "5'/3' End Trimming", desc: "Truncates bases from sequence ends." },
  { id: "delete_block", label: "Internal Deletion", desc: "Deletes contiguous base spans." },
];

export default function StressPage() {
  const { construct, hasActiveConstruct } = useConstruct();

  const [subRatePct, setSubRatePct] = useState<number>(1.0);
  const [indelRatePct, setIndelRatePct] = useState<number>(0.2);
  const [trials, setTrials] = useState<number>(20);
  const [isRunningStress, setIsRunningStress] = useState(false);
  const [stressRes, setStressRes] = useState<StressResult | null>(null);

  const [attackType, setAttackType] = useState<AttackVectorId>("random_mutation");
  const [attackIntensityPct, setAttackIntensityPct] = useState<number>(5);
  const [isRunningAttack, setIsRunningAttack] = useState(false);
  const [attackRes, setAttackRes] = useState<AttackResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!hasActiveConstruct || !construct.sequence) {
    return (
      <div className="p-6 max-w-5xl mx-auto w-full">
        <EmptyConstructState
          title="No Stamped Sequence Loaded"
          description="Stamp a coding sequence first to test Reed-Solomon recovery under sequencing noise and stripping attacks."
          icon={Activity}
        />
      </div>
    );
  }

  const handleRunStress = async () => {
    setIsRunningStress(true);
    setErrorMsg(null);
    try {
      const res = await runStressTest({
        sequence: construct.sequence,
        substitutionRate: subRatePct / 100,
        indelRate: indelRatePct / 100,
        trials,
      });
      setStressRes(res.data);
    } catch (err: any) {
      setErrorMsg(err?.message || "Channel stress test failed.");
    } finally {
      setIsRunningStress(false);
    }
  };

  const handleRunAttack = async () => {
    setIsRunningAttack(true);
    setErrorMsg(null);
    try {
      const res = await runAttackSimulation({
        sequence: construct.sequence,
        attackType,
        intensity: attackIntensityPct / 100,
      });
      setAttackRes(res.data);
    } catch (err: any) {
      setErrorMsg(err?.message || "Attack simulation failed.");
    } finally {
      setIsRunningAttack(false);
    }
  };

  const curveData =
    stressRes?.curve?.map((pt) => ({
      noise: `${(pt.noiseRate * 100).toFixed(1)}%`,
      recovery: parseFloat(pt.recoveryPercent.toFixed(1)),
    })) || [];

  return (
    <div className="p-6 max-w-6xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#e5e7eb] pb-4">
        <div>
          <p className="text-xs font-medium text-[#f97316] mb-1">Step 4 of 5</p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">
            Sequencing Noise &amp; Attack Testing
          </h1>
          <p className="text-sm text-[#6b7280] mt-1">
            Measure RS(16,8) watermark survival on <strong>{construct.geneName}</strong> under simulated Illumina/Nanopore errors and adversarial stripping attacks.
          </p>
        </div>
        <Link href="/registry" className="shrink-0">
          <Button variant="outline" size="sm" className="gap-1.5 text-xs whitespace-nowrap shrink-0">
            Next: Registry <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </Link>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg border border-[#f97316] bg-[#fff7ed] text-xs text-[#171717]">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Channel Noise Sweep */}
        <Card className="lg:col-span-7">
          <CardHeader className="pb-3 border-b border-[#e5e7eb]">
            <CardTitle className="text-sm">Sequencing Noise Sweep (POST /api/stress)</CardTitle>
            <CardDescription className="text-xs">
              Configure substitution and indel rates (0.1%–5.0%) to test error-correction limits.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#6b7280]">Substitution Rate</span>
                  <span className="font-mono font-medium">{subRatePct.toFixed(1)}%</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={5.0}
                  step={0.1}
                  value={subRatePct}
                  onChange={(e) => setSubRatePct(parseFloat(e.target.value))}
                  className="w-full accent-[#171717]"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#6b7280]">Indel Rate</span>
                  <span className="font-mono font-medium">{indelRatePct.toFixed(1)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2.0}
                  step={0.1}
                  value={indelRatePct}
                  onChange={(e) => setIndelRatePct(parseFloat(e.target.value))}
                  className="w-full accent-[#171717]"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#6b7280]">Monte Carlo Trials</span>
                  <span className="font-mono font-medium">{trials}</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={50}
                  step={5}
                  value={trials}
                  onChange={(e) => setTrials(parseInt(e.target.value, 10))}
                  className="w-full accent-[#171717]"
                />
              </div>
            </div>

            <Button
              onClick={handleRunStress}
              disabled={isRunningStress}
              className="w-full bg-[#171717] hover:bg-[#262626] text-[#ffffff] h-9 text-xs font-medium gap-2"
            >
              {isRunningStress ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Activity className="w-3.5 h-3.5" strokeWidth={1.5} />
              )}
              Run Channel Stress Sweep
            </Button>

            {stressRes && (
              <div className="space-y-4 pt-2 border-t border-[#e5e7eb]">
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa]">
                    <span className="text-[#6b7280] block">Recovery Rate</span>
                    <span className="text-lg font-semibold font-mono text-[#171717]">
                      {stressRes.recoveryRate.toFixed(1)}%
                    </span>
                  </div>
                  <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa]">
                    <span className="text-[#6b7280] block">Mean RS Errors Fixed</span>
                    <span className="text-lg font-semibold font-mono text-[#f97316]">
                      {(stressRes.averageErrorsCorrected ?? stressRes.meanErrorsCorrected ?? 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa]">
                    <span className="text-[#6b7280] block">Breakdown Reached</span>
                    <span className="text-lg font-semibold font-mono text-[#171717]">
                      {stressRes.breakdownThresholdReached ? "Yes" : "No"}
                    </span>
                  </div>
                </div>

                {curveData.length > 0 && (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={curveData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                        <XAxis dataKey="noise" stroke="#6b7280" fontSize={11} tickLine={false} />
                        <YAxis stroke="#6b7280" fontSize={11} tickLine={false} domain={[0, 100]} unit="%" />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#ffffff",
                            border: "1px solid #e5e7eb",
                            borderRadius: "8px",
                            fontSize: "12px",
                            fontFamily: "monospace",
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="recovery"
                          name="RS(16,8) Recovery (%)"
                          stroke="#f97316"
                          strokeWidth={2}
                          dot={{ r: 3, fill: "#f97316" }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Attacker Arena */}
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <CardHeader className="pb-3 border-b border-[#e5e7eb]">
            <CardTitle className="text-sm">Adversarial Attack Arena (POST /api/attack)</CardTitle>
            <CardDescription className="text-xs">
              Test watermark survival against deliberate stripping attacks.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-4 flex-1">
            <div className="space-y-2">
              {ATTACK_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setAttackType(opt.id)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors duration-150 cursor-pointer ${
                    attackType === opt.id
                      ? "border-[#171717] bg-[#fafafa]"
                      : "border-[#e5e7eb] bg-[#ffffff] hover:bg-[#fafafa]"
                  }`}
                >
                  <div className="text-xs font-medium text-[#171717]">{opt.label}</div>
                  <div className="text-[11px] text-[#6b7280] mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>

            <div className="text-xs">
              <div className="flex justify-between mb-1">
                <span className="text-[#6b7280]">Attack Intensity</span>
                <span className="font-mono font-medium">{attackIntensityPct}%</span>
              </div>
              <input
                type="range"
                min={1}
                max={40}
                step={1}
                value={attackIntensityPct}
                onChange={(e) => setAttackIntensityPct(parseInt(e.target.value, 10))}
                className="w-full accent-[#171717]"
              />
            </div>

            <Button
              variant="outline"
              onClick={handleRunAttack}
              disabled={isRunningAttack}
              className="w-full h-9 text-xs font-medium gap-2"
            >
              {isRunningAttack ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5" strokeWidth={1.5} />
              )}
              Run Attack Simulation
            </Button>

            {attackRes && (
              <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#6b7280]">Watermark Survived</span>
                  <span className="font-mono font-semibold text-[#171717]">
                    {attackRes.watermarkSurvived ? "YES (Recovered)" : "NO (Erased)"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6b7280]">Protein Intact</span>
                  <span className="font-mono text-[#171717]">
                    {attackRes.proteinIntact ? "Yes (100%)" : "No (Altered)"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6b7280]">Mutations Applied</span>
                  <span className="font-mono text-[#171717]">{attackRes.mutationsApplied}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6b7280]">Estimated Break-Point</span>
                  <span className="font-mono text-[#f97316]">{(attackRes.breakPointEstimated * 100).toFixed(1)}%</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
