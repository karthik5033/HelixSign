"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Dna,
  Upload,
  Download,
  Copy,
  Check,
  ArrowRight,
  ArrowDown,
  RefreshCw,
  FolderOpen,
  X,
  Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MlPipelineStatusBadge } from "@/components/shared/MlPipelineStatusBadge";
import { useConstruct } from "@/lib/ConstructContext";
import {
  stampConstruct,
  verifyConstruct,
  runStealthCheck,
} from "@/lib/mlPipelineClient";
import {
  BENCHMARK_PRESETS,
  computeGcContent,
  getCodonAdaptiveness,
} from "@/lib/codonMetrics";

function parseFastaText(raw: string): { header: string; sequence: string } {
  const lines = raw.split(/\r?\n/);
  let header = "";
  const seqParts: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith(">")) {
      if (!header) header = trimmed.slice(1).trim();
    } else {
      seqParts.push(trimmed.replace(/[^ACGTacgt]/g, "").toUpperCase());
    }
  }
  return { header, sequence: seqParts.join("") };
}

const EXAMPLE_STRAND_CODONS = [
  { wt: "ATG", st: "ATG", aa: "Met", isCarrier: false, rs: "" },
  { wt: "GAG", st: "GAA", aa: "Glu", isCarrier: true, rs: "0x7E" },
  { wt: "CTG", st: "CTA", aa: "Leu", isCarrier: true, rs: "0x3B" },
  { wt: "GTG", st: "GTA", aa: "Val", isCarrier: true, rs: "0xA4" },
  { wt: "GCG", st: "GCG", aa: "Ala", isCarrier: false, rs: "" },
];

function ProofPreviewSimulation() {
  const [stage, setStage] = useState<number>(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setStage((prev) => (prev + 1) % 3);
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  const stageMeta = [
    {
      label: "1. Read",
      desc: "Gene is read in 3-letter codons (5' → 3').",
    },
    {
      label: "2. Embed",
      desc: "3rd wobble base at carrier codons stores your ID.",
    },
    {
      label: "3. Verify",
      desc: "Translated amino acids remain 100% identical.",
    },
  ];

  return (
    <div className="space-y-2.5">
      {/* Top Preview Header */}
      <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#e5e7eb]">
        <div className="min-w-0">
          <span className="text-xs font-semibold text-[#171717] block">
            Example Strand Simulation
          </span>
          <span className="text-[11px] text-[#6b7280] block min-h-[16px]">
            {stageMeta[stage].desc}
          </span>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#f4f4f5] text-[#6b7280] border border-[#e5e7eb] shrink-0">
          Preview
        </span>
      </div>

      {/* Row 1: Original DNA Strand + Inline Explanation Below */}
      <div
        className={`p-2.5 rounded-lg border transition-colors duration-500 ease-in-out space-y-1.5 ${
          stage === 0 ? "border-[#171717] bg-[#ffffff]" : "border-[#e5e7eb] bg-[#fafafa]"
        }`}
      >
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-[#171717]">Original DNA (5&apos; → 3&apos;)</span>
          <span className="font-mono text-[#6b7280]">15 bp · 5 codons</span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {EXAMPLE_STRAND_CODONS.map((c, idx) => {
            const highlight = stage === 0 && c.isCarrier;
            return (
              <div
                key={idx}
                className={`py-2 px-1 rounded-md border text-center font-mono transition-colors duration-500 ease-in-out ${
                  highlight
                    ? "border-[#171717] bg-[#fafafa] text-[#171717]"
                    : "border-[#e5e7eb] bg-[#ffffff] text-[#6b7280]"
                }`}
              >
                <div className="text-[9px] text-[#9ca3af] leading-none mb-1">#{idx + 1}</div>
                <div className="text-xs font-semibold text-[#171717]">{c.wt}</div>
                <div className="text-[10px] text-[#6b7280] mt-0.5">{c.aa}</div>
              </div>
            );
          })}
        </div>
        <p
          className={`text-[11px] leading-snug pt-1 transition-colors duration-500 ease-in-out ${
            stage === 0 ? "text-[#171717] font-medium" : "text-[#6b7280]"
          }`}
        >
          Codons <span className="font-mono">#2 (GAG)</span>, <span className="font-mono">#3 (CTG)</span>, and{" "}
          <span className="font-mono">#4 (GTG)</span> have spare 3rd-base slots ready to hold data.
        </p>
      </div>

      {/* Flow Arrow 1 -> 2 */}
      <div className="flex items-center justify-center gap-2 text-[11px] font-mono">
        <ArrowDown
          className={`w-3.5 h-3.5 transition-colors duration-500 ease-in-out ${
            stage >= 1 ? "text-[#171717]" : "text-[#d4d4d8]"
          }`}
          strokeWidth={1.75}
        />
        <span className={`transition-colors duration-500 ease-in-out ${stage >= 1 ? "text-[#171717] font-medium" : "text-[#9ca3af]"}`}>
          RS(16,8) + Keyed Wobble Edit
        </span>
      </div>

      {/* Row 2: Watermarked DNA Strand + Inline Explanation Below */}
      <div
        className={`p-3 rounded-lg border transition-colors duration-500 ease-in-out space-y-2 ${
          stage === 1 ? "border-[#171717] bg-[#ffffff]" : "border-[#e5e7eb] bg-[#fafafa]"
        }`}
      >
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-[#171717]">Watermarked DNA (5&apos; → 3&apos;)</span>
          <span className="font-mono text-[#171717] font-medium">3 carrier edits</span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {EXAMPLE_STRAND_CODONS.map((c, idx) => {
            const edited = stage >= 1 && c.isCarrier;
            return (
              <div
                key={idx}
                className={`py-2 px-1 rounded-md border text-center font-mono transition-colors duration-500 ease-in-out ${
                  edited
                    ? "border-[#171717] bg-[#f4f4f5]"
                    : "border-[#e5e7eb] bg-[#ffffff]"
                }`}
              >
                <div className="text-[9px] text-[#9ca3af] leading-none mb-1">#{idx + 1}</div>
                <div className="text-xs font-semibold text-[#171717]">
                  {c.isCarrier ? (
                    <>
                      {c.st.slice(0, 2)}
                      <span className={edited ? "text-[#171717] underline" : ""}>
                        {c.st.slice(2)}
                      </span>
                    </>
                  ) : (
                    c.st
                  )}
                </div>
                <div className="text-[10px] text-[#6b7280] mt-0.5">
                  {c.isCarrier ? c.rs : "—"}
                </div>
              </div>
            );
          })}
        </div>
        <p
          className={`text-[11px] leading-snug pt-1 transition-colors duration-500 ease-in-out ${
            stage === 1 ? "text-[#171717] font-medium" : "text-[#6b7280]"
          }`}
        >
          Only the 3rd base changed: <span className="font-mono text-[#171717] font-semibold">#2 GAG→GAA</span>,{" "}
          <span className="font-mono text-[#171717] font-semibold">#3 CTG→CTA</span>,{" "}
          <span className="font-mono text-[#171717] font-semibold">#4 GTG→GTA</span> (stores <span className="font-mono">0x7E, 0x3B, 0xA4</span>).
        </p>
      </div>

      {/* Flow Arrow 2 -> 3 */}
      <div className="flex items-center justify-center gap-2 text-[11px] font-mono">
        <ArrowDown
          className={`w-3.5 h-3.5 transition-colors duration-500 ease-in-out ${
            stage === 2 ? "text-[#e87a64]" : "text-[#d4d4d8]"
          }`}
          strokeWidth={1.75}
        />
        <span className={`transition-colors duration-500 ease-in-out ${stage === 2 ? "text-[#171717] font-medium" : "text-[#9ca3af]"}`}>
          In-Silico Translation Check
        </span>
      </div>

      {/* Row 3: Translated Protein Chain + Inline Explanation Below */}
      <div
        className={`p-3 rounded-lg border transition-colors duration-500 ease-in-out space-y-2 ${
          stage === 2 ? "border-[#171717] bg-[#ffffff]" : "border-[#e5e7eb] bg-[#fafafa]"
        }`}
      >
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-[#171717]">Translated Protein</span>
          <span className="font-mono font-semibold text-[#171717]">100% Identical</span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {EXAMPLE_STRAND_CODONS.map((c, idx) => (
            <div
              key={idx}
              className={`py-1.5 px-1 rounded-md border text-center font-mono transition-colors duration-500 ease-in-out ${
                stage === 2 && c.isCarrier
                  ? "border-[#171717] bg-[#fafafa]"
                  : "border-[#e5e7eb] bg-[#ffffff]"
              }`}
            >
              <span className="text-xs font-semibold text-[#171717]">{c.aa}</span>
            </div>
          ))}
        </div>
        <p
          className={`text-[11px] leading-snug pt-1 transition-colors duration-500 ease-in-out ${
            stage === 2 ? "text-[#171717] font-medium" : "text-[#6b7280]"
          }`}
        >
          <span className="font-mono">GAA=Glu</span>, <span className="font-mono">CTA=Leu</span>,{" "}
          <span className="font-mono">GTA=Val</span> → exact same <span className="font-mono">Met-Glu-Leu-Val-Ala</span> chain (0 changes).
        </p>
      </div>
    </div>
  );
}

export default function StampPage() {
  const { construct, hasActiveConstruct, setStampedData, resetConstruct } = useConstruct();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [sequenceInput, setSequenceInput] = useState<string>(
    construct.originalSequence || ""
  );
  const [geneName, setGeneName] = useState<string>(
    construct.geneName || ""
  );
  const [isEditingSeq, setIsEditingSeq] = useState<boolean>(
    Boolean(construct.originalSequence)
  );
  const [simStep, setSimStep] = useState<number>(0);

  useEffect(() => {
    if (sequenceInput.length > 0 || isEditingSeq) return;
    const timer = setInterval(() => {
      setSimStep((prev) => (prev + 1) % 3);
    }, 3500);
    return () => clearInterval(timer);
  }, [sequenceInput, isEditingSeq]);
  const [ownerName, setOwnerName] = useState<string>(
    construct.owner || "ApexBio Laboratory"
  );
  const [projectName, setProjectName] = useState<string>(
    construct.project || "Project Helios"
  );
  const [batchName, setBatchName] = useState<string>(
    construct.batchId || "B-2026-X1"
  );
  const [hostOrganism, setHostOrganism] = useState<string>(
    construct.hostOrganism || "E. coli K-12 RefSeq"
  );

  const [isStamping, setIsStamping] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isSampleModalOpen, setIsSampleModalOpen] = useState(false);
  const [isViewDnaModalOpen, setIsViewDnaModalOpen] = useState(false);
  const [selectedCodonIdx, setSelectedCodonIdx] = useState<number | null>(null);

  const cleanSeq = sequenceInput.replace(/[^ACGTacgt]/g, "").toUpperCase();
  const codonCount = Math.floor(cleanSeq.length / 3);
  const isInFrame = cleanSeq.length >= 9 && cleanSeq.length % 3 === 0;
  const liveGc = cleanSeq.length > 0 ? computeGcContent(cleanSeq) : 0;
  const showProof = Boolean(
    hasActiveConstruct &&
      construct.stampResult &&
      cleanSeq.length > 0 &&
      cleanSeq === construct.originalSequence.replace(/[^ACGTacgt]/g, "").toUpperCase()
  );

  const handleHighlightCodon = (codonIndex: number) => {
    setSelectedCodonIdx(codonIndex);
    setIsEditingSeq(true);
    const targetBaseStart = codonIndex * 3;
    const targetBaseEnd = targetBaseStart + 3;

    // Map clean base offsets to raw textarea offsets (in case of whitespace/newlines)
    let baseCount = 0;
    let rawStart = -1;
    let rawEnd = -1;
    for (let i = 0; i < sequenceInput.length; i++) {
      if (/[ACGTacgt]/.test(sequenceInput[i])) {
        if (baseCount === targetBaseStart) rawStart = i;
        baseCount++;
        if (baseCount === targetBaseEnd) {
          rawEnd = i + 1;
          break;
        }
      }
    }

    if (rawStart >= 0 && rawEnd > rawStart && textareaRef.current) {
      const el = textareaRef.current;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(rawStart, rawEnd);
      }, 150);
    }
  };

  const handleLoadPreset = (presetIdx: number) => {
    const p = BENCHMARK_PRESETS[presetIdx];
    if (!p) return;
    setSequenceInput(p.sequence);
    setGeneName(p.gene);
    setErrorMsg(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const parsed = parseFastaText(text);
      if (parsed.sequence.length > 0) {
        setSequenceInput(parsed.sequence);
        if (parsed.header) {
          setGeneName(parsed.header.split(/\s+/)[0].slice(0, 40));
        }
        setErrorMsg(null);
      } else {
        setErrorMsg("No valid A/C/G/T bases found in uploaded file.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleStamp = async () => {
    if (!isInFrame) {
      setErrorMsg("Sequence length must be a multiple of 3 (complete codons) and at least 9 bp.");
      return;
    }
    setIsStamping(true);
    setErrorMsg(null);
    try {
      const res = await stampConstruct({
        ownerName: ownerName.trim() || "ApexBio Laboratory",
        projectName: projectName.trim() || "Project Helios",
        batchName: batchName.trim() || "B-2026-X1",
        sequence: cleanSeq,
        host: hostOrganism,
        geneName: geneName.trim() || "Custom CDS",
      });

      if (!res?.data) {
        throw new Error("Empty response from /api/stamp");
      }

      const [verifyRes, stealthRes] = await Promise.allSettled([
        verifyConstruct(res.data.stampedSequence),
        runStealthCheck(res.data.stampedSequence),
      ]);

      setStampedData({
        stamp: res.data,
        original: cleanSeq,
        gene: geneName.trim() || "Custom CDS",
        owner: ownerName.trim() || "ApexBio Laboratory",
        project: projectName.trim() || "Project Helios",
        batch: batchName.trim() || "B-2026-X1",
        host: hostOrganism,
        verify: verifyRes.status === "fulfilled" ? verifyRes.value : null,
        stealth: stealthRes.status === "fulfilled" ? stealthRes.value : null,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to stamp coding sequence.");
    } finally {
      setIsStamping(false);
    }
  };

  const handleCopyStamped = () => {
    if (!construct.sequence) return;
    navigator.clipboard.writeText(construct.sequence);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownloadFasta = () => {
    if (!construct.sequence) return;
    const header = `>${construct.geneName || "construct"} | owner=${construct.owner} | project=${construct.project} | batch=${construct.batchId}`;
    const wrapped = construct.sequence.match(/.{1,70}/g)?.join("\n") || construct.sequence;
    const blob = new Blob([`${header}\n${wrapped}\n`], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(construct.geneName || "helixsign_stamped").replace(/\s+/g, "_")}.fasta`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-6xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#e5e7eb] pb-4">
        <div>
          <p className="text-xs font-medium text-[#e87a64] mb-1">Step 1 of 5</p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">
            Watermark Coding Sequence
          </h1>
          <p className="text-sm text-[#6b7280] mt-1">
            Embed an error-corrected ownership ID into synonymous codons while keeping the translated protein 100% identical.
          </p>
        </div>
        <MlPipelineStatusBadge compact />
      </div>

      {/* Input Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Sequence & Metadata */}
        <Card className="lg:col-span-7">
          <CardHeader className="pb-3 border-b border-[#e5e7eb] flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm">Coding Sequence (5&apos; → 3&apos; Sense)</CardTitle>
              <CardDescription className="text-xs">
                Paste raw nucleotides, upload a FASTA file, or pick a sample gene.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsSampleModalOpen(true)}
                className="gap-1.5 text-xs"
              >
                <FolderOpen className="w-3.5 h-3.5" strokeWidth={1.5} />
                Sample Genes (10)
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".fasta,.fa,.fna,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="gap-1.5 text-xs"
              >
                <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                Upload FASTA
              </Button>
            </div>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            {!isEditingSeq && sequenceInput.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#e5e7eb] bg-[#fafafa] p-5 space-y-4">
                <div className="text-center space-y-1">
                  <p className="text-sm font-medium text-[#171717]">
                    Upload your FASTA file, pick a sample gene, or paste DNA
                  </p>
                  <p className="text-xs text-[#6b7280]">
                    Your sequence stays private and is watermarked without changing any amino acids.
                  </p>
                </div>

                {/* Live Workflow Simulation Inside Box */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  {[
                    {
                      step: "01",
                      title: "Input CDS",
                      sample: "5' ATG GAG CTG 3'",
                    },
                    {
                      step: "02",
                      title: "Embed ID",
                      sample: "GAG → GAA (Glu)",
                    },
                    {
                      step: "03",
                      title: "Proof Ready",
                      sample: "100% Protein • RS",
                    },
                  ].map((item, idx) => {
                    const active = simStep === idx;
                    const arrowActive = simStep > idx;
                    return (
                      <React.Fragment key={item.step}>
                        <div
                          className={`flex-1 min-w-0 p-3 rounded-lg border transition-colors duration-150 ${
                            active
                              ? "border-[#e87a64] bg-[#ffffff]"
                              : "border-[#e5e7eb] bg-[#ffffff]/60"
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-mono gap-2">
                            <span className={active ? "text-[#e87a64] font-semibold" : "text-[#6b7280]"}>
                              STEP {item.step}
                            </span>
                            <span className={active ? "text-[#171717] font-medium" : "text-[#9ca3af]"}>
                              {item.title}
                            </span>
                          </div>
                          <div className="mt-1.5 font-mono text-[11px] text-[#171717] whitespace-nowrap">
                            {item.sample}
                          </div>
                        </div>
                        {idx < 2 && (
                          <div className="flex items-center justify-center shrink-0 py-0.5 sm:py-0">
                            <ArrowRight
                              className={`w-4 h-4 rotate-90 sm:rotate-0 transition-colors duration-150 ${
                                arrowActive ? "text-[#e87a64]" : "text-[#d4d4d8]"
                              }`}
                              strokeWidth={1.75}
                            />
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>

                <div className="flex justify-center pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditingSeq(true)}
                    className="text-xs bg-[#ffffff] text-[#171717]"
                  >
                    Paste sequence manually
                  </Button>
                </div>
              </div>
            ) : (
              <textarea
                ref={textareaRef}
                value={sequenceInput}
                onChange={(e) => setSequenceInput(e.target.value)}
                rows={8}
                spellCheck={false}
                placeholder="Paste A/C/G/T coding sequence (multiple of 3 bases)..."
                className="w-full rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-3 font-mono text-xs text-[#171717] focus:outline-none focus:ring-1 focus:ring-[#171717] leading-relaxed selection:bg-[#e87a64]/30 selection:text-[#171717]"
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#6b7280]">
              <span>
                Length: <strong className="text-[#171717]">{cleanSeq.length.toLocaleString()} bp</strong> ({codonCount} codons)
              </span>
              <span>
                Reading Frame:{" "}
                <strong className="text-[#171717]">
                  {cleanSeq.length === 0 ? "Awaiting sequence" : isInFrame ? "In-frame (mod 3 = 0)" : "Invalid length"}
                </strong>
              </span>
              <div className="flex items-center gap-3">
                <span>
                  GC: <strong className="text-[#171717]">{liveGc.toFixed(1)}%</strong>
                </span>
                {(sequenceInput.length > 0 || isEditingSeq) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSequenceInput("");
                      setGeneName("");
                      setIsEditingSeq(false);
                      resetConstruct();
                    }}
                    className="text-[11px] text-[#6b7280] hover:text-[#171717] underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#e5e7eb]">
              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Gene / Construct Name</label>
                <Input value={geneName} onChange={(e) => setGeneName(e.target.value)} className="text-xs h-8" />
              </div>
              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Host Organism</label>
                <Input value={hostOrganism} onChange={(e) => setHostOrganism(e.target.value)} className="text-xs h-8" />
              </div>
              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Owner / Organization</label>
                <Input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="text-xs h-8" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-medium text-[#6b7280] block mb-1">Project</label>
                  <Input value={projectName} onChange={(e) => setProjectName(e.target.value)} className="text-xs h-8" />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#6b7280] block mb-1">Batch ID</label>
                  <Input value={batchName} onChange={(e) => setBatchName(e.target.value)} className="text-xs h-8" />
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-lg border border-[#e87a64] bg-[#fdf2f0] text-xs text-[#171717]">
                {errorMsg}
              </div>
            )}

            <Button
              onClick={handleStamp}
              disabled={isStamping || !isInFrame}
              className="w-full bg-[#171717] hover:bg-[#262626] text-[#ffffff] h-10 text-sm font-medium gap-2"
            >
              {isStamping ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                  Embedding Reed-Solomon Watermark...
                </>
              ) : (
                <>
                  <Dna className="w-4 h-4" strokeWidth={1.5} />
                  Stamp Sequence (POST /api/stamp)
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Right: Proof Summary */}
        <Card className="lg:col-span-5 flex flex-col justify-between">
          {showProof && construct.stampResult && (
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Biochemical &amp; Translation Proof</CardTitle>
              <CardDescription className="text-xs">
                Live output from RS(16,8) embedder and in-silico translation check.
              </CardDescription>
            </CardHeader>
          )}
          <CardContent className={`${showProof && construct.stampResult ? "pt-4" : "pt-5"} space-y-4 flex-1`}>
            {!showProof || !construct.stampResult ? (
              <ProofPreviewSimulation />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    {
                      label: "Protein Identity",
                      value: `${construct.peptideIdentity.toFixed(1)}%`,
                      sub: "0 amino acid changes",
                      align: "left-0",
                      plainTitle: "Same Protein Guaranteed",
                      plainDesc:
                        "Your gene still makes the exact same protein. None of the amino acids changed, so the organism works identically.",
                    },
                    {
                      label: "Codon Adaptation (CAI)",
                      value: construct.caiScore.toFixed(3),
                      sub: "Host Table 11",
                      align: "right-0",
                      plainTitle: "Naturalness for Host Cell",
                      plainDesc:
                        "Shows how natural the edited DNA letters look to the host cell. Closer to 1.000 means healthy, normal protein expression.",
                    },
                    {
                      label: "GC Content",
                      value: `${construct.gcContent.toFixed(1)}%`,
                      sub: `Before: ${construct.stampResult.stats.gcBefore.toFixed(1)}%`,
                      align: "left-0",
                      plainTitle: "DNA Stability & Printability",
                      plainDesc:
                        "The share of G and C bases in your DNA. Keeping this balanced ensures DNA synthesis machines can build your gene cleanly.",
                    },
                    {
                      label: "Carrier Codons",
                      value: String(construct.mutations.length),
                      sub: `Max homopolymer: ${construct.stampResult.stats.longestHomopolymer} bp`,
                      align: "right-0",
                      plainTitle: "Hidden Watermark Slots",
                      plainDesc:
                        "How many redundant DNA codons were tweaked to hide your lab ID and error-correction bits, plus the longest repeated base run.",
                    },
                  ].map((metric) => (
                    <div
                      key={metric.label}
                      className="group relative p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] hover:border-[#171717] transition-colors duration-150 cursor-help"
                    >
                      <span className="text-[11px] text-[#6b7280] block">{metric.label}</span>
                      <span className="text-lg font-semibold font-mono text-[#171717]">
                        {metric.value}
                      </span>
                      <span className="text-[11px] text-[#6b7280] block">{metric.sub}</span>

                      {/* Smooth, viewport-safe hover explanation */}
                      <div
                        className={`pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute bottom-full mb-2 ${metric.align} w-60 max-w-[calc(100vw-3rem)] z-30 rounded-lg border border-[#e5e7eb] bg-[#ffffff] p-3 shadow-sm`}
                      >
                        <div className="text-xs font-semibold text-[#171717]">
                          {metric.plainTitle}
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#6b7280]">
                          {metric.plainDesc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Math Behind This Stamp */}
                <div className="rounded-lg border border-[#e5e7eb] bg-[#fafafa] overflow-hidden">
                  <div className="px-3.5 py-2 border-b border-[#e5e7eb] bg-[#ffffff] text-xs font-semibold text-[#171717]">
                    Math Behind This Stamp
                  </div>
                  <div className="divide-y divide-[#e5e7eb] text-[11px] font-mono">
                    <div className="px-3.5 py-2 flex items-center justify-between gap-3">
                      <span className="text-[#6b7280] shrink-0">ECC (RS 16,8 GF 2^8)</span>
                      <span className="text-[#171717] font-medium text-right whitespace-nowrap">
                        {construct.stampResult.stats.capacityUsed} / {construct.stampResult.stats.capacityTotal} bits (t=4)
                      </span>
                    </div>
                    <div className="px-3.5 py-2 flex items-center justify-between gap-3">
                      <span className="text-[#6b7280] shrink-0">Carrier Density</span>
                      <span className="text-[#171717] font-medium text-right whitespace-nowrap">
                        {construct.mutations.length} / {codonCount} (
                        {((construct.mutations.length / Math.max(1, codonCount)) * 100).toFixed(1)}%)
                      </span>
                    </div>
                    <div className="px-3.5 py-2 flex items-center justify-between gap-3">
                      <span className="text-[#6b7280] shrink-0">GC Shift (ΔGC)</span>
                      <span className="text-[#171717] font-medium text-right whitespace-nowrap">
                        {Math.abs(construct.gcContent - construct.stampResult.stats.gcBefore).toFixed(2)}%
                      </span>
                    </div>
                    <div className="px-3.5 py-2 flex items-center justify-between gap-3">
                      <span className="text-[#6b7280] shrink-0">Translation</span>
                      <span className="text-[#e87a64] font-semibold text-right whitespace-nowrap">
                        {codonCount} codons → 0 aa changes
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => setIsViewDnaModalOpen(true)}
                    className="gap-1.5 text-xs flex-1 whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
                    View DNA
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleCopyStamped} className="gap-1.5 text-xs flex-1 whitespace-nowrap">
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "Copied" : "Copy DNA"}
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleDownloadFasta} className="gap-1.5 text-xs flex-1 whitespace-nowrap">
                    <Download className="w-3.5 h-3.5" />
                    FASTA
                  </Button>
                </div>

                {/* Next Step Workflow Links */}
                <div className="pt-3 border-t border-[#e5e7eb] space-y-2">
                  <span className="text-[11px] font-medium text-[#6b7280] block">Next Steps in Workflow</span>
                  <div className="flex flex-wrap gap-2">
                    <Link href="/verify" className="flex-1 min-w-[100px]">
                      <Button variant="outline" size="sm" className="w-full text-xs gap-1 justify-between whitespace-nowrap">
                        Verify ID <ArrowRight className="w-3 h-3 shrink-0" />
                      </Button>
                    </Link>
                    <Link href="/stealth" className="flex-1 min-w-[115px]">
                      <Button variant="outline" size="sm" className="w-full text-xs gap-1 justify-between whitespace-nowrap">
                        Stealth Check <ArrowRight className="w-3 h-3 shrink-0" />
                      </Button>
                    </Link>
                    <Link href="/stress" className="flex-1 min-w-[105px]">
                      <Button variant="outline" size="sm" className="w-full text-xs gap-1 justify-between whitespace-nowrap">
                        Stress Lab <ArrowRight className="w-3 h-3 shrink-0" />
                      </Button>
                    </Link>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Synonymous Codon Edits Table */}
      {showProof && construct.mutations.length > 0 && (
        <Card>
          <CardHeader className="pb-3 border-b border-[#e5e7eb]">
            <CardTitle className="text-sm">Synonymous Codon Edits ({construct.mutations.length} Modified Loci)</CardTitle>
            <CardDescription className="text-xs">
              Every modified codon encodes the exact same amino acid as the original sequence.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 max-h-80 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-[#fafafa]">
                  <TableHead className="text-xs font-mono">Codon Index</TableHead>
                  <TableHead className="text-xs font-mono">Original Codon</TableHead>
                  <TableHead className="text-xs font-mono">Stamped Codon</TableHead>
                  <TableHead className="text-xs font-mono">Amino Acid</TableHead>
                  <TableHead className="text-xs font-mono text-right">Host Weight (w_i)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {construct.mutations.slice(0, 50).map((m) => {
                  const isRowSelected = selectedCodonIdx === m.codonIndex;
                  return (
                    <TableRow
                      key={m.codonIndex}
                      onClick={() => handleHighlightCodon(m.codonIndex)}
                      className={`cursor-pointer transition-colors duration-150 ${
                        isRowSelected ? "bg-[#fdf2f0]" : "hover:bg-[#fafafa]"
                      }`}
                    >
                      <TableCell className="font-mono text-xs py-2.5">#{m.codonIndex + 1}</TableCell>
                      <TableCell className="font-mono text-xs py-2.5 text-[#6b7280]">{m.fromCodon}</TableCell>
                      <TableCell className="font-mono text-xs py-2.5 font-semibold text-[#e87a64]">{m.toCodon}</TableCell>
                      <TableCell className="font-mono text-xs py-2.5">{m.aminoAcid}</TableCell>
                      <TableCell className="font-mono text-xs py-2.5 text-right">
                        {getCodonAdaptiveness(m.toCodon, m.aminoAcid).toFixed(3)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Sample Genes (10) Picker Modal */}
      {isSampleModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4"
          onClick={() => setIsSampleModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-xl border border-[#e5e7eb] bg-[#ffffff] shadow-sm overflow-hidden flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#e5e7eb]">
              <div>
                <h2 className="text-sm font-semibold text-[#171717]">Select a Reference Coding Sequence</h2>
                <p className="text-xs text-[#6b7280] mt-0.5">Choose from 10 available biological gene benchmarks to load into the editor.</p>
              </div>
              <button
                onClick={() => setIsSampleModalOpen(false)}
                className="p-1.5 rounded-lg text-[#6b7280] hover:bg-[#f4f4f5] hover:text-[#171717] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {BENCHMARK_PRESETS.slice(0, 10).map((p, idx) => {
                const isSelected = geneName === p.gene;
                return (
                  <button
                    key={p.id}
                    onClick={() => {
                      handleLoadPreset(idx);
                      setIsSampleModalOpen(false);
                    }}
                    className={`p-3 rounded-lg border text-left transition-colors duration-150 cursor-pointer flex flex-col justify-between gap-1 ${
                      isSelected
                        ? "border-[#171717] bg-[#fafafa]"
                        : "border-[#e5e7eb] bg-[#ffffff] hover:bg-[#fafafa]"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-xs font-mono font-semibold text-[#171717]">{p.id}</span>
                      <span className="text-[11px] font-mono text-[#6b7280] bg-[#fafafa] border border-[#e5e7eb] px-1.5 py-0.5 rounded">
                        {p.sequence.length.toLocaleString()} bp
                      </span>
                    </div>
                    <span className="text-xs text-[#6b7280] truncate w-full">{p.gene}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* View New Watermarked DNA Strand Modal */}
      {isViewDnaModalOpen && showProof && construct.sequence && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4"
          onClick={() => setIsViewDnaModalOpen(false)}
        >
          <div
            className="w-full max-w-3xl rounded-xl border border-[#e5e7eb] bg-[#ffffff] shadow-sm overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#e5e7eb]">
              <div>
                <h2 className="text-sm font-semibold text-[#171717]">
                  Generated Watermarked DNA Strand (5&apos; → 3&apos;)
                </h2>
                <p className="text-xs text-[#6b7280] mt-0.5">
                  {construct.sequence.length.toLocaleString()} bp ({Math.floor(construct.sequence.length / 3)} codons) · Highlighted codons carry your ownership watermark
                </p>
              </div>
              <button
                onClick={() => setIsViewDnaModalOpen(false)}
                className="p-1.5 rounded-lg text-[#6b7280] hover:bg-[#f4f4f5] hover:text-[#171717] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 bg-[#fafafa]">
              <div className="flex flex-wrap gap-1.5 font-mono text-xs">
                {(() => {
                  const mutMap = new Map(construct.mutations.map((m) => [m.codonIndex, m]));
                  const totalCodons = Math.floor(construct.sequence.length / 3);
                  return Array.from({ length: totalCodons }, (_, idx) => {
                    const codon = construct.sequence.slice(idx * 3, idx * 3 + 3);
                    const mut = mutMap.get(idx);
                    return (
                      <span
                        key={idx}
                        title={
                          mut
                            ? `Codon #${idx + 1}: ${mut.fromCodon} → ${mut.toCodon} (${mut.aminoAcid})`
                            : `Codon #${idx + 1}: ${codon} (unchanged)`
                        }
                        className={`px-1.5 py-0.5 rounded border ${
                          mut
                            ? "border-[#e87a64] bg-[#fdf2f0] text-[#e87a64] font-semibold"
                            : "border-[#e5e7eb] bg-[#ffffff] text-[#171717]"
                        }`}
                      >
                        {codon}
                      </span>
                    );
                  });
                })()}
              </div>
            </div>

            <div className="px-5 py-3 border-t border-[#e5e7eb] bg-[#ffffff] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 text-[11px] text-[#6b7280]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded border border-[#e87a64] bg-[#fdf2f0] inline-block" />
                  Modified carrier codon ({construct.mutations.length})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded border border-[#e5e7eb] bg-[#ffffff] inline-block" />
                  Original codon
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleCopyStamped} className="gap-1.5 text-xs">
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied" : "Copy DNA"}
                </Button>
                <Button variant="outline" size="sm" onClick={handleDownloadFasta} className="gap-1.5 text-xs">
                  <Download className="w-3.5 h-3.5" />
                  Download FASTA
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
