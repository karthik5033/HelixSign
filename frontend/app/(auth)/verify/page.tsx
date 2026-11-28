"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import { ShieldCheck, Search, Upload, RefreshCw, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useConstruct } from "@/lib/ConstructContext";
import {
  verifyConstruct,
  traceConstruct,
  simulateChannel,
  type VerifyResult,
  type TraceMatch,
} from "@/lib/mlPipelineClient";

export default function VerifyPage() {
  const { construct, hasActiveConstruct } = useConstruct();
  const fileRef = useRef<HTMLInputElement>(null);

  const [suspectSeq, setSuspectSeq] = useState<string>("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [isTracing, setIsTracing] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [verifyRes, setVerifyRes] = useState<VerifyResult | null>(null);
  const [traceMatches, setTraceMatches] = useState<TraceMatch[] | null>(null);
  const [noiseNote, setNoiseNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const cleanSeq = suspectSeq.replace(/[^ACGTacgt]/g, "").toUpperCase();

  const handleLoadActive = () => {
    if (construct.sequence) {
      setSuspectSeq(construct.sequence);
      setNoiseNote(null);
      setErrorMsg(null);
    }
  };

  const handleInjectNoise = async () => {
    if (!cleanSeq) return;
    setIsMutating(true);
    setErrorMsg(null);
    try {
      const res = await simulateChannel({
        sequence: cleanSeq,
        substitutionRate: 0.01,
        indelRate: 0.002,
      });
      setSuspectSeq(res.noisySequence);
      setNoiseNote(`Injected ${res.mutationsApplied} simulated sequencing errors (1.0% sub, 0.2% indel).`);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to simulate channel noise.");
    } finally {
      setIsMutating(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || "");
      const cleaned = raw
        .split(/\r?\n/)
        .filter((l) => !l.trim().startsWith(">"))
        .join("")
        .replace(/[^ACGTacgt]/g, "")
        .toUpperCase();
      setSuspectSeq(cleaned);
      setNoiseNote(null);
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleVerify = async () => {
    if (cleanSeq.length < 9) {
      setErrorMsg("Enter a valid DNA sequence (at least 9 bp).");
      return;
    }
    setIsVerifying(true);
    setErrorMsg(null);
    try {
      const res = await verifyConstruct(cleanSeq);
      setVerifyRes(res);
    } catch (err: any) {
      setErrorMsg(err?.message || "Verification request failed.");
    } finally {
      setIsVerifying(false);
    }
  };

  const handleTrace = async () => {
    if (cleanSeq.length < 9) {
      setErrorMsg("Enter a valid DNA sequence (at least 9 bp).");
      return;
    }
    setIsTracing(true);
    setErrorMsg(null);
    try {
      const res = await traceConstruct(cleanSeq);
      setTraceMatches(res.data?.matches || []);
    } catch (err: any) {
      setErrorMsg(err?.message || "Forensic trace request failed.");
    } finally {
      setIsTracing(false);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#e5e7eb] pb-4">
        <div>
          <p className="text-xs font-medium text-[#f97316] mb-1">Step 2 of 5</p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">
            Verify Watermark &amp; Forensic Trace
          </h1>
          <p className="text-sm text-[#6b7280] mt-1">
            Recover hidden ownership IDs from suspect or mutated DNA sequences using Reed-Solomon RS(16,8) decoding and registry matching.
          </p>
        </div>
        <Link href="/stealth" className="shrink-0">
          <Button variant="outline" size="sm" className="gap-1.5 text-xs whitespace-nowrap shrink-0">
            Next: Stealth Check <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Suspect Sequence Input */}
        <Card className="lg:col-span-7">
          <CardHeader className="pb-3 border-b border-[#e5e7eb] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-sm">Suspect DNA Sequence</CardTitle>
              <CardDescription className="text-xs">
                Paste a sequenced sample or load your active stamped sequence.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hasActiveConstruct && (
                <Button variant="outline" size="sm" onClick={handleLoadActive} className="text-xs whitespace-nowrap shrink-0">
                  Use Active Stamped
                </Button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept=".fasta,.fa,.fna,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
              <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} className="text-xs gap-1.5 whitespace-nowrap shrink-0">
                <Upload className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                Upload FASTA
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <textarea
              value={suspectSeq}
              onChange={(e) => setSuspectSeq(e.target.value)}
              rows={8}
              spellCheck={false}
              placeholder="Paste suspect A/C/G/T sequence..."
              className="w-full rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-3 font-mono text-xs text-[#171717] focus:outline-none focus:ring-1 focus:ring-[#171717] leading-relaxed"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#6b7280]">
              <span>Length: <strong className="text-[#171717]">{cleanSeq.length.toLocaleString()} bp</strong></span>
              <div className="flex flex-wrap items-center gap-2">
                {suspectSeq.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSuspectSeq("");
                      setVerifyRes(null);
                      setTraceMatches(null);
                      setNoiseNote(null);
                      setErrorMsg(null);
                    }}
                    className="text-xs h-7 whitespace-nowrap shrink-0 text-[#6b7280]"
                  >
                    Clear
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleInjectNoise}
                  disabled={isMutating || cleanSeq.length < 9}
                  className="text-xs h-7 whitespace-nowrap shrink-0"
                >
                  {isMutating ? "Mutating..." : "Simulate 1% Noise"}
                </Button>
              </div>
            </div>

            {noiseNote && (
              <div className="p-2.5 rounded-lg border border-[#e5e7eb] bg-[#fafafa] text-xs font-mono text-[#6b7280]">
                {noiseNote}
              </div>
            )}
            {errorMsg && (
              <div className="p-2.5 rounded-lg border border-[#f97316] bg-[#fff7ed] text-xs text-[#171717]">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Button
                onClick={handleVerify}
                disabled={isVerifying || cleanSeq.length < 9}
                className="bg-[#171717] hover:bg-[#262626] text-[#ffffff] h-10 text-xs font-medium gap-2 whitespace-nowrap shrink-0"
              >
                {isVerifying ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                )}
                Verify Watermark
              </Button>
              <Button
                variant="outline"
                onClick={handleTrace}
                disabled={isTracing || cleanSeq.length < 9}
                className="h-10 text-xs font-medium gap-2 whitespace-nowrap shrink-0"
              >
                {isTracing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Search className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                )}
                Trace Origin in Registry
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Right: Decode & Trace Results */}
        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">RS(16,8) Watermark Decode Result</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {!verifyRes ? (
                <p className="text-xs text-[#6b7280] py-6 text-center">
                  Run <strong>Verify Watermark</strong> to extract the embedded ID.
                </p>
              ) : verifyRes.status === "not_found" || !verifyRes.data ? (
                <div className="p-4 rounded-lg border border-[#f97316] bg-[#fff7ed] text-xs text-[#171717]">
                  No valid watermark recovered (errors exceeded Reed-Solomon correction capacity).
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-4 py-1.5 border-b border-[#e5e7eb]">
                    <span className="text-[#6b7280] shrink-0">Status</span>
                    <span className="font-mono font-semibold text-[#171717] uppercase whitespace-nowrap">{verifyRes.status}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-1.5 border-b border-[#e5e7eb]">
                    <span className="text-[#6b7280] shrink-0">Owner</span>
                    <span className="font-mono font-medium text-[#171717] text-right truncate">{verifyRes.data.owner}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-1.5 border-b border-[#e5e7eb]">
                    <span className="text-[#6b7280] shrink-0">Project / Batch</span>
                    <span className="font-mono text-[#171717] text-right truncate">{verifyRes.data.project} / {verifyRes.data.batch}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-1.5 border-b border-[#e5e7eb]">
                    <span className="text-[#6b7280] shrink-0">RS Errors Corrected</span>
                    <span className="font-mono text-[#f97316] font-semibold whitespace-nowrap">{verifyRes.data.errorsCorrected} symbols</span>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-1.5">
                    <span className="text-[#6b7280] shrink-0">Confidence</span>
                    <span className="font-mono text-[#171717] whitespace-nowrap">{(verifyRes.data.confidenceScore * 100).toFixed(1)}%</span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Forensic Registry Matches</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {traceMatches === null ? (
                <p className="text-xs text-[#6b7280] py-6 text-center">
                  Run <strong>Trace Origin in Registry</strong> to search registered constructs.
                </p>
              ) : traceMatches.length === 0 ? (
                <p className="text-xs text-[#6b7280] py-6 text-center">
                  No matching sequences found in the SQLite registry.
                </p>
              ) : (
                <div className="space-y-3">
                  {traceMatches.map((m) => (
                    <div key={m.stampId} className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] text-xs space-y-1">
                      <div className="flex items-center justify-between font-medium text-[#171717]">
                        <span>{m.owner} ({m.project})</span>
                        <span className="font-mono text-[#f97316]">{m.similarityPercent.toFixed(1)}% match</span>
                      </div>
                      <p className="font-mono text-[11px] text-[#6b7280]">
                        Batch: {m.batch} • Confidence: {(m.confidence * 100).toFixed(0)}% • Tampered regions: {m.tamperedRegions.length}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
