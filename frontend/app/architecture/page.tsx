"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Dna } from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { SystemTopologyDiagram } from "@/components/architecture/SystemTopologyDiagram";

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Outer ECC Layer — Reed-Solomon RS(16,8)",
    detail:
      "Encodes the 64-bit ownership payload (Organization, Project, Batch, MAC) over GF(2^8) into a 128-bit codeword capable of correcting up to 4 symbol errors per tile.",
    endpoint: "POST /api/stamp -> POST /ml/embed",
  },
  {
    step: "02",
    title: "Keyed HKDF & Distribution-Preserving Embedder",
    detail:
      "Uses HKDF-SHA256 to select carrier codon indices and applies synonymous codon substitution with a distribution-preserving embedder (DPE) that samples carrier codons to match host codon statistics, guaranteeing 100.0% protein identity.",
    endpoint: "POST /ml/embed",
  },
  {
    step: "03",
    title: "Informed-Warden Steganalysis Detectors",
    detail:
      "Scores stamped sequences using held-out k-mer XGBoost and 1D-CNN classifiers; corpus-level detectability under the informed-warden threat model is published in /benchmark.",
    endpoint: "POST /api/stealth -> POST /ml/detect",
  },
  {
    step: "04",
    title: "Channel Noise, Attack Arena & Recovery",
    detail:
      "Applies sequencing substitutions, indels (0.1%–5%), trimming, and synonymous recoding, then verifies recovery and traces origin against the SQLite registry.",
    endpoint: "POST /api/stress, /api/attack, /api/verify, /api/trace",
  },
];

export default function ArchitecturePage() {
  return (
    <div className="min-h-screen bg-[#ffffff] text-[#171717] flex flex-col font-sans">
      {/* Navbar */}
      <header className="sticky top-0 z-30 w-full border-b border-[#e5e7eb] bg-[#ffffff]">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <AppLogo size="md" />
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/benchmark" className="text-xs font-medium text-[#6b7280] hover:text-[#171717]">
              Benchmark
            </Link>
            <Link href="/docs" className="text-xs font-medium text-[#6b7280] hover:text-[#171717]">
              Docs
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

      <main className="max-w-6xl mx-auto w-full px-6 py-12 space-y-10">
        <div className="space-y-2 border-b border-[#e5e7eb] pb-6">
          <p className="text-xs font-medium text-[#f97316]">System Architecture</p>
          <h1 className="text-3xl font-semibold tracking-tight text-[#171717]">
            Keyed Synonymous DNA Watermarking Pipeline
          </h1>
          <p className="text-sm text-[#6b7280] max-w-2xl">
            End-to-end architecture combining Reed-Solomon GF(256) error correction, HKDF-keyed carrier selection, synonymous codon substitution with 100% protein identity, and a distribution-preserving embedder (DPE).
          </p>
        </div>

        {/* 4-Stage Flow */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PIPELINE_STEPS.map((item) => (
            <Card key={item.step}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-[#f97316] font-semibold">STAGE {item.step}</span>
                  <span className="text-[11px] font-mono text-[#6b7280] bg-[#fafafa] border border-[#e5e7eb] px-2 py-0.5 rounded">
                    {item.endpoint}
                  </span>
                </div>
                <CardTitle className="text-base pt-1">{item.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-xs leading-relaxed">
                  {item.detail}
                </CardDescription>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* System Topology Diagram */}
        <Card>
          <CardHeader className="pb-3 border-b border-[#e5e7eb]">
            <CardTitle className="text-sm">Service Topology (:3000 Frontend → :3001 Backend → :8000 ML)</CardTitle>
            <CardDescription className="text-xs">
              Data flow between Next.js UI, Node/SQLite API orchestration, and Python FastAPI inference.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <SystemTopologyDiagram />
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Link href="/stamp">
            <Button className="gap-2 text-xs">
              Start Stamping Sequences <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </Link>
        </div>
      </main>
    </div>
  );
}
