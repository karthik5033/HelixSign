"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Database, Download, RefreshCw, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fetchRegistry, stampConstruct, type RegistryItem } from "@/lib/mlPipelineClient";
import { BENCHMARK_PRESETS } from "@/lib/codonMetrics";
import { useConstruct } from "@/lib/ConstructContext";

export default function RegistryPage() {
  const router = useRouter();
  const { setStampedData } = useConstruct();
  const [items, setItems] = useState<RegistryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingPresetId, setLoadingPresetId] = useState<string | null>(null);

  const loadRegistry = async () => {
    setLoading(true);
    const data = await fetchRegistry();
    setItems(data);
    setLoading(false);
  };

  useEffect(() => {
    loadRegistry();
  }, []);

  const handleLoadIntoWorkspace = (item: RegistryItem) => {
    if (!item.stampedSequence) return;
    setStampedData({
      stamp: {
        stampId: item.id,
        owner: item.ownerName || item.owner || "ApexBio Laboratory",
        project: item.projectName || item.project || "HelixSign",
        batch: item.batchName || item.batch || "B-2026",
        originalSequenceLength: item.stampedSequence.length,
        stampedSequence: item.stampedSequence,
        proteinTranslation: "",
        proteinIdentityPercent: 100,
        mutations: [],
        stats: {
          gcBefore: 50,
          gcAfter: 50,
          caiSimilarity: 0.988,
          longestHomopolymer: 4,
          capacityUsed: item.capacityUsed || 64,
          capacityTotal: item.capacityTotal || 128,
        },
        createdAt: item.createdAt,
      },
      original: item.stampedSequence,
      gene: item.geneName || item.projectName || "Registered Construct",
      owner: item.ownerName || item.owner || "ApexBio Laboratory",
      project: item.projectName || item.project || "HelixSign",
      batch: item.batchName || item.batch || "B-2026",
      host: item.host || "E. coli K-12 RefSeq",
    });
    router.push("/stealth");
  };

  const handleStampReference = async (presetId: string) => {
    const preset = BENCHMARK_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setLoadingPresetId(presetId);
    try {
      const res = await stampConstruct({
        ownerName: "ApexBio Laboratory",
        projectName: "Reference Benchmark",
        batchName: "REF-01",
        sequence: preset.sequence,
        host: "E. coli K-12 RefSeq",
        geneName: preset.gene,
      });
      if (res?.data) {
        setStampedData({
          stamp: res.data,
          original: preset.sequence,
          gene: preset.gene,
          owner: "ApexBio Laboratory",
          project: "Reference Benchmark",
          batch: "REF-01",
          host: "E. coli K-12 RefSeq",
        });
        await loadRegistry();
      }
    } finally {
      setLoadingPresetId(null);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "helixsign_registry.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-6xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#e5e7eb] pb-4">
        <div>
          <p className="text-xs font-medium text-[#e87a64] mb-1">Step 5 of 5</p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">
            Watermark Registry &amp; Reference Genes
          </h1>
          <p className="text-sm text-[#6b7280] mt-1">
            Persistent SQLite registry of stamped DNA constructs, SHA-256 hashes, and reference E. coli coding sequences.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={loadRegistry} className="gap-1.5 text-xs whitespace-nowrap shrink-0">
            <RefreshCw className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportJson} disabled={items.length === 0} className="gap-1.5 text-xs whitespace-nowrap shrink-0">
            <Download className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
            Export JSON
          </Button>
        </div>
      </div>

      {/* Persisted Registry Table */}
      <Card>
        <CardHeader className="pb-3 border-b border-[#e5e7eb]">
          <CardTitle className="text-sm flex items-center gap-2">
            <Database className="w-4 h-4 text-[#171717]" strokeWidth={1.5} />
            Registered Stamped Constructs ({items.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Each entry records the owner, project, batch, and SHA-256 sequence hash for ownership disputes.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-[#fafafa]">
                <TableHead className="text-xs font-mono">Gene / Construct</TableHead>
                <TableHead className="text-xs font-mono">Owner</TableHead>
                <TableHead className="text-xs font-mono">Project / Batch</TableHead>
                <TableHead className="text-xs font-mono">SHA-256 Hash</TableHead>
                <TableHead className="text-xs font-mono text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-xs text-[#6b7280]">
                    Loading registry...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-xs text-[#6b7280]">
                    No constructs stamped yet.{" "}
                    <Link href="/stamp" className="text-[#e87a64] underline">
                      Stamp your first sequence
                    </Link>
                    .
                  </TableCell>
                </TableRow>
              ) : (
                items.map((it) => (
                  <TableRow key={it.id}>
                    <TableCell className="text-xs font-medium text-[#171717] py-3">
                      {it.geneName || it.projectName || "Construct"}
                    </TableCell>
                    <TableCell className="text-xs text-[#6b7280] py-3">
                      {it.ownerName || it.owner}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-[#6b7280] py-3">
                      {it.projectName || it.project} / {it.batchName || it.batch}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-[#6b7280] py-3">
                      {it.sequenceHash.slice(0, 16)}...
                    </TableCell>
                    <TableCell className="text-right py-3">
                      {it.stampedSequence && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleLoadIntoWorkspace(it)}
                          className="text-xs h-7 gap-1 whitespace-nowrap shrink-0"
                        >
                          Inspect <ArrowRight className="w-3 h-3" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Reference Gene Library */}
      <Card>
        <CardHeader className="pb-3 border-b border-[#e5e7eb]">
          <CardTitle className="text-sm">Reference E. coli &amp; Reporter Genes</CardTitle>
          <CardDescription className="text-xs">
            Built-in coding sequence benchmarks ready to stamp and test.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {BENCHMARK_PRESETS.slice(0, 6).map((p) => (
            <div key={p.id} className="p-4 rounded-xl border border-[#e5e7eb] bg-[#fafafa] flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#171717]">{p.id}</span>
                  <span className="text-xs font-mono text-[#6b7280]">{p.sequence.length.toLocaleString()} bp</span>
                </div>
                <p className="text-xs text-[#6b7280] mt-1">{p.gene}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleStampReference(p.id)}
                disabled={loadingPresetId === p.id}
                className="w-full text-xs h-8 bg-[#ffffff] whitespace-nowrap shrink-0"
              >
                {loadingPresetId === p.id ? "Stamping..." : "Stamp & Save to Registry"}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
