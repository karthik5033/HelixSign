"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Dna, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useConstruct } from "@/lib/ConstructContext";
import { stampConstruct, verifyConstruct, runStealthCheck } from "@/lib/mlPipelineClient";
import { BENCHMARK_PRESETS } from "@/lib/codonMetrics";

interface EmptyConstructStateProps {
  title: string;
  description: string;
  icon?: React.ComponentType<{ className?: string }>;
  suggestedAction?: string;
}

export function EmptyConstructState({
  title,
  description,
  icon: Icon = Dna,
  suggestedAction = "Stamp a coding sequence first, or load the E. coli lacZ reference gene.",
}: EmptyConstructStateProps) {
  const { setStampedData } = useConstruct();
  const [isLoadingSample, setIsLoadingSample] = useState(false);

  const handleQuickLoadSample = async () => {
    setIsLoadingSample(true);
    const preset = BENCHMARK_PRESETS[0];
    try {
      const res = await stampConstruct({
        ownerName: "ApexBio Laboratory",
        projectName: "Project Helios",
        batchName: "B-2026-X1",
        sequence: preset.sequence,
        host: "E. coli K-12 RefSeq",
        geneName: preset.gene,
      });

      if (res && res.data) {
        const [verRes, stealthRes] = await Promise.allSettled([
          verifyConstruct(res.data.stampedSequence),
          runStealthCheck(res.data.stampedSequence),
        ]);

        setStampedData({
          stamp: res.data,
          original: preset.sequence,
          gene: preset.gene,
          owner: "ApexBio Laboratory",
          project: "Project Helios",
          batch: "B-2026-X1",
          host: "E. coli K-12 RefSeq",
          verify: verRes.status === "fulfilled" ? verRes.value : null,
          stealth: stealthRes.status === "fulfilled" ? stealthRes.value : null,
        });
      }
    } catch (err) {
      console.error("Failed to load sample construct:", err);
    } finally {
      setIsLoadingSample(false);
    }
  };

  return (
    <Card className="border border-dashed border-[#e5e7eb] bg-[#ffffff] max-w-2xl mx-auto my-8">
      <CardContent className="pt-8 pb-8 px-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-[#fafafa] border border-[#e5e7eb] flex items-center justify-center mx-auto text-[#171717]">
          <Icon className="w-6 h-6 text-[#171717]" />
        </div>

        <div className="space-y-1.5 max-w-lg mx-auto">
          <h2 className="text-base font-semibold text-[#171717] tracking-tight">{title}</h2>
          <p className="text-xs sm:text-sm text-[#6b7280] leading-relaxed">
            {description}
          </p>
          <p className="text-xs font-mono text-[#f97316] font-medium pt-1">
            {suggestedAction}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link href="/stamp">
            <Button className="bg-[#171717] hover:bg-[#262626] text-[#ffffff] font-medium text-xs gap-2 h-9 px-4 cursor-pointer">
              <Dna className="w-3.5 h-3.5" strokeWidth={1.5} />
              Go to Stamp Sequence
            </Button>
          </Link>

          <Button
            variant="outline"
            onClick={handleQuickLoadSample}
            disabled={isLoadingSample}
            className="text-xs font-mono gap-2 h-9 px-4 cursor-pointer border-[#e5e7eb] hover:bg-[#fafafa]"
          >
            {isLoadingSample ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
                Stamping Reference Gene...
              </>
            ) : (
              <>Load &amp; Stamp lacZ Reference</>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
