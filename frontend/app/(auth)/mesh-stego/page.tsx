"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Box,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  KeyRound,
  Layers,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MetricCard } from "@/components/shared/MetricCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { PipelineStages, type PipelineStage, type PipelineState } from "@/components/shared/PipelineStages";
import { StructureViewer, type ViewerMode } from "@/components/mesh-stego/StructureViewer";
import { MeshAnalysisTab } from "@/components/mesh-stego/MeshAnalysisTab";
import {
  atomKey,
  detectFormat,
  parseMmcif,
  parseObj,
  parsePdb,
  parseStlAscii,
  writeMmcif,
  writeObj,
  writePdb,
  writeStlAscii,
  type Mesh,
  type Structure,
  type StructureFormat,
} from "@/lib/structureFormats";
import { SAMPLE_STRUCTURES } from "@/lib/sampleStructures";
import { DEFAULT_QIM_DELTA, embed, verify, type CarrierRecord, type EmbedResult, type VerifyResult } from "@/lib/meshStego";
import { compare, fitnessVerdict, type FitnessMetrics, type FitnessVerdict } from "@/lib/structureFitness";

type ActiveTab = "embed" | "extract" | "analysis" | "architecture" | "settings";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

function isStructure(x: Structure | Mesh): x is Structure {
  return "atoms" in x;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function computeFingerprintHex(input: Structure | Mesh): Promise<string> {
  const keys: string[] = [];
  if (isStructure(input)) {
    for (const a of input.atoms) {
      if (a.element.trim().toUpperCase() === "H") continue;
      if (a.resName.trim().toUpperCase() === "HOH") continue;
      keys.push(atomKey(a));
    }
  } else {
    const n = Math.floor(input.vertices.length / 3);
    for (let i = 0; i < n; i++) keys.push(String(i));
  }
  keys.sort();
  const data = new TextEncoder().encode(keys.join("\n"));
  const hash = await globalThis.crypto.subtle.digest("SHA-256", data);
  return toHex(new Uint8Array(hash));
}

function parseByFormat(text: string, fmt: Exclude<StructureFormat, "unknown">): Structure | Mesh {
  if (fmt === "pdb") return parsePdb(text);
  if (fmt === "mmcif") return parseMmcif(text);
  if (fmt === "obj") return parseObj(text);
  return parseStlAscii(text);
}

function serializeByFormat(data: Structure | Mesh, fmt: Exclude<StructureFormat, "unknown">): string {
  if (isStructure(data)) {
    return fmt === "mmcif" ? writeMmcif(data) : writePdb(data);
  }
  return fmt === "stl" ? writeStlAscii(data) : writeObj(data);
}

const EMBED_STAGES: Array<{ key: string; label: string; hint: string }> = [
  { key: "keys", label: "Derive subkeys", hint: "HKDF-SHA256 over the secret: selection, direction and MAC keys." },
  { key: "eligible", label: "Collect eligible carriers", hint: "Every atom or vertex allowed to move under the current exclusions." },
  { key: "fingerprint", label: "Fingerprint the structure", hint: "SHA-256 over the sorted carrier keys, binding the payload to this geometry." },
  { key: "payload", label: "Build the payload", hint: "96 bits: owner ID, timestamp and a truncated HMAC tag." },
  { key: "carriers", label: "Rank and select carriers", hint: "Keyed HMAC ranking picks which carriers hold which bit." },
  { key: "displace", label: "Quantise coordinates", hint: "QIM shifts each carrier along its own keyed unit direction." },
  { key: "fitness", label: "Measure structural fitness", hint: "Kabsch superposition, then RMSD, dihedrals and clash counts." },
  { key: "verdict", label: "Score the verdict", hint: "Checks the measured distortion against the publication thresholds." },
];

function MeshStegoContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlTab = (searchParams.get("tab") as ActiveTab) || "embed";

  const [activeTab, setActiveTab] = useState<ActiveTab>(
    ["embed", "extract", "analysis", "architecture", "settings"].includes(urlTab) ? urlTab : "embed",
  );

  useEffect(() => {
    if (["embed", "extract", "analysis", "architecture", "settings"].includes(urlTab)) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const switchTab = (t: ActiveTab) => {
    setActiveTab(t);
    router.replace(t === "embed" ? "/mesh-stego" : `/mesh-stego?tab=${t}`);
  };

  // Input & Settings state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [sourceName, setSourceName] = useState<string>("1CRN.pdb");
  const [sourceFormat, setSourceFormat] = useState<Exclude<StructureFormat, "unknown">>("pdb");
  const [originalData, setOriginalData] = useState<Structure | Mesh | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [owner, setOwner] = useState<string>("Acme Bio");
  const [secret, setSecret] = useState<string>("helixsign-mesh-demo-key");
  const [showSecret, setShowSecret] = useState<boolean>(false);
  const [delta, setDelta] = useState<number>(DEFAULT_QIM_DELTA);
  const [repetitionSetting, setRepetitionSetting] = useState<number | "auto">("auto");
  const [excludeHydrogens, setExcludeHydrogens] = useState<boolean>(true);
  const [excludeWaters, setExcludeWaters] = useState<boolean>(true);
  const [defaultViewerMode, setDefaultViewerMode] = useState<ViewerMode>("structure");
  const [settingsLoaded, setSettingsLoaded] = useState<boolean>(false);

  // Embed output state (retained for Extract & Analysis tabs)
  const [isEmbedding, setIsEmbedding] = useState<boolean>(false);
  const [stageIndex, setStageIndex] = useState<number>(0);
  const [stageResults, setStageResults] = useState<Record<string, string>>({});
  const [pipelineState, setPipelineState] = useState<PipelineState>("idle");
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [embedResult, setEmbedResult] = useState<EmbedResult<Structure | Mesh> | null>(null);
  const [fitness, setFitness] = useState<FitnessMetrics | null>(null);
  const [verdict, setVerdict] = useState<FitnessVerdict | null>(null);
  const [fingerprintHex, setFingerprintHex] = useState<string>("");
  const [viewerMode, setViewerMode] = useState<ViewerMode>("structure");
  const [copiedPayload, setCopiedPayload] = useState<boolean>(false);

  // Extract tab & Analysis handoff state
  const suspectInputRef = useRef<HTMLInputElement>(null);
  const refInputRef = useRef<HTMLInputElement>(null);
  const [attackedData, setAttackedData] = useState<{ name: string; data: Structure | Mesh } | null>(null);
  const [suspectName, setSuspectName] = useState<string>("");
  const [suspectData, setSuspectData] = useState<Structure | Mesh | null>(null);
  const [refName, setRefName] = useState<string>("");
  const [refData, setRefData] = useState<Structure | Mesh | null>(null);
  const [extractOwner, setExtractOwner] = useState<string>("Acme Bio");
  const [extractSecret, setExtractSecret] = useState<string>("helixsign-mesh-demo-key");
  const [showExtractSecret, setShowExtractSecret] = useState<boolean>(false);
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);
  const [extractViewerMode, setExtractViewerMode] = useState<ViewerMode>("carriers");

  // Load persisted settings from localStorage
  useEffect(() => {
    try {
      const raw = globalThis.localStorage?.getItem("helixsign-mesh-settings");
      if (raw) {
        const s = JSON.parse(raw);
        if (typeof s.delta === "number" && s.delta >= 0.004 && s.delta <= 0.02) setDelta(s.delta);
        if (s.repetitionSetting === "auto" || (typeof s.repetitionSetting === "number" && s.repetitionSetting >= 1)) {
          setRepetitionSetting(s.repetitionSetting);
        }
        if (typeof s.excludeHydrogens === "boolean") setExcludeHydrogens(s.excludeHydrogens);
        if (typeof s.excludeWaters === "boolean") setExcludeWaters(s.excludeWaters);
        if (["structure", "carriers", "heatmap", "overlay"].includes(s.defaultViewerMode)) {
          setDefaultViewerMode(s.defaultViewerMode);
          setViewerMode(s.defaultViewerMode);
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setSettingsLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!settingsLoaded) return;
    try {
      globalThis.localStorage?.setItem(
        "helixsign-mesh-settings",
        JSON.stringify({ delta, repetitionSetting, excludeHydrogens, excludeWaters, defaultViewerMode }),
      );
    } catch {
      // ignore storage errors
    }
  }, [delta, repetitionSetting, excludeHydrogens, excludeWaters, defaultViewerMode, settingsLoaded]);

  // Load default 1CRN sample on mount
  useEffect(() => {
    void loadSample(SAMPLE_STRUCTURES[0].file, SAMPLE_STRUCTURES[0].format);
  }, []);

  async function loadSample(url: string, fmt: Exclude<StructureFormat, "unknown">) {
    setLoadError(null);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to fetch sample (${res.status})`);
      const text = await res.text();
      const parsed = parseByFormat(text, fmt);
      setSourceName(url.split("/").pop() || `sample.${fmt}`);
      setSourceFormat(fmt);
      setOriginalData(parsed);
      setEmbedResult(null);
      setFitness(null);
      setVerdict(null);
      setEmbedError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load sample");
    }
  }

  async function handleFile(file: File) {
    setLoadError(null);
    if (file.size > MAX_FILE_BYTES) {
      setLoadError(`File too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Max allowed is 10 MB.`);
      return;
    }
    try {
      const text = await file.text();
      const fmt = detectFormat(file.name, text);
      if (fmt === "unknown") {
        setLoadError("Unsupported format. Upload a .pdb, .cif/.mmcif, .obj, or ASCII .stl file.");
        return;
      }
      const parsed = parseByFormat(text, fmt);
      const count = isStructure(parsed) ? parsed.atoms.length : parsed.vertices.length / 3;
      if (count === 0) {
        setLoadError("No valid atoms or mesh vertices found in the uploaded file.");
        return;
      }
      setSourceName(file.name);
      setSourceFormat(fmt);
      setOriginalData(parsed);
      setEmbedResult(null);
      setFitness(null);
      setVerdict(null);
      setEmbedError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to parse file.");
    }
  }

  function generateRandomSecret() {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    setSecret(toHex(bytes));
  }

  async function handleEmbed() {
    if (!originalData) return;
    if (!owner.trim() || !secret.trim()) {
      setEmbedError("Owner name and secret key are required.");
      return;
    }
    setIsEmbedding(true);
    setEmbedError(null);
    setPipelineState("running");
    setStageIndex(0);
    setStageResults({});
    // Each phase reports the figure it produced, then yields a frame so the
    // step can paint before the next one starts.
    const mark = async (key: string, detail: string) => {
      setStageResults((prev) => ({ ...prev, [key]: detail }));
      setStageIndex((i) => i + 1);
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    };
    try {
      const res = await embed(originalData, {
        owner: owner.trim(),
        secret,
        delta,
        repetition: repetitionSetting === "auto" ? undefined : repetitionSetting,
        excludeHydrogens,
        excludeWaters,
        onPhase: mark,
      });
      const fit = compare(originalData, res.stamped);
      await mark(
        "fitness",
        `RMSD ${(fit.kind === "protein" ? fit.rmsdAll : fit.vertexRmsd).toFixed(5)} A`,
      );
      const v = fitnessVerdict(fit);
      await mark("verdict", v.pass ? "PASS" : "CHECK");
      const fp = await computeFingerprintHex(originalData);
      setEmbedResult(res);
      setFitness(fit);
      setVerdict(v);
      setFingerprintHex(fp);
      setViewerMode("carriers");
      setSuspectData(res.stamped);
      setSuspectName(`${sourceName.replace(/\.[^.]+$/, "")}.stamped.${sourceFormat === "mmcif" ? "cif" : sourceFormat}`);
      setExtractOwner(owner.trim());
      setExtractSecret(secret);
      setVerifyResult(null);
      setPipelineState("done");
    } catch (err) {
      setEmbedError(err instanceof Error ? err.message : "Embedding failed.");
      setPipelineState("error");
    } finally {
      setIsEmbedding(false);
    }
  }

  function downloadStampedFile() {
    if (!embedResult) return;
    const text = serializeByFormat(embedResult.stamped, sourceFormat);
    const ext = sourceFormat === "mmcif" ? "cif" : sourceFormat;
    const base = sourceName.replace(/\.[^.]+$/, "");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${base}.stamped.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadCertificate() {
    if (!embedResult) return;
    const payload = embedResult.payload;
    const dv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
    const cert = {
      schema: "HelixSign-Mesh-Certificate-v1",
      sourceFile: sourceName,
      format: sourceFormat,
      owner,
      ownerIdHex: toHex(payload.subarray(0, 4)),
      timestampMin: dv.getUint32(4, false),
      hmacTagHex: toHex(payload.subarray(8, 12)),
      structureFingerprintSha256: fingerprintHex,
      carrierCount: embedResult.stats.carrierCount,
      repetition: embedResult.stats.repetition,
      deltaAngstrom: delta,
      maxDisplacement: embedResult.stats.maxDisplacement,
      rmsd: embedResult.stats.rmsd,
      fitnessVerdict: verdict?.pass ?? null,
    };
    const blob = new Blob([JSON.stringify(cert, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sourceName.replace(/\.[^.]+$/, "")}.certificate.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSuspectFile(file: File) {
    setExtractError(null);
    if (file.size > MAX_FILE_BYTES) {
      setExtractError(`File too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Max allowed is 10 MB.`);
      return;
    }
    try {
      const text = await file.text();
      const fmt = detectFormat(file.name, text);
      if (fmt === "unknown") {
        setExtractError("Unsupported format. Upload a .pdb, .cif/.mmcif, .obj, or ASCII .stl file.");
        return;
      }
      setSuspectData(parseByFormat(text, fmt));
      setSuspectName(file.name);
      setVerifyResult(null);
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : "Failed to parse suspect file.");
    }
  }

  async function handleReferenceFile(file: File) {
    setExtractError(null);
    if (file.size > MAX_FILE_BYTES) {
      setExtractError(`Reference too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Max allowed is 10 MB.`);
      return;
    }
    try {
      const text = await file.text();
      const fmt = detectFormat(file.name, text);
      if (fmt === "unknown") {
        setExtractError("Unsupported reference format.");
        return;
      }
      setRefData(parseByFormat(text, fmt));
      setRefName(file.name);
      setVerifyResult(null);
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : "Failed to parse reference file.");
    }
  }

  async function handleRunDecoder() {
    if (!suspectData) return;
    if (!extractSecret.trim() || !extractOwner.trim()) {
      setExtractError("Owner name and secret key are required to decode.");
      return;
    }
    setIsExtracting(true);
    setExtractError(null);
    try {
      const res = await verify(suspectData, {
        owner: extractOwner.trim(),
        secret: extractSecret,
        delta,
        reference: refData ?? undefined,
        repetition: repetitionSetting === "auto" ? undefined : repetitionSetting,
        excludeHydrogens,
        excludeWaters,
      });
      setVerifyResult(res);
      setExtractViewerMode("carriers");
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : "Decoding failed.");
    } finally {
      setIsExtracting(false);
    }
  }

  const foundCarrierSet = useMemo(
    () => (verifyResult ? new Set(verifyResult.foundCarrierKeys) : undefined),
    [verifyResult],
  );
  const missingCarrierSet = useMemo(
    () => (verifyResult ? new Set(verifyResult.missingCarrierKeys) : undefined),
    [verifyResult],
  );

  const decodedTimestampStr = useMemo(() => {
    if (!verifyResult) return "—";
    const dv = new DataView(
      verifyResult.payload.buffer,
      verifyResult.payload.byteOffset,
      verifyResult.payload.byteLength,
    );
    const mins = dv.getUint32(4, false);
    return new Date(mins * 60000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
  }, [verifyResult]);

  const carrierKeys = useMemo(
    () => (embedResult ? new Set(embedResult.carriers.map((c: CarrierRecord) => c.key)) : undefined),
    [embedResult],
  );

  const carrierBits = useMemo(
    () =>
      embedResult
        ? new Map<string, 0 | 1>(embedResult.carriers.map((c: CarrierRecord) => [c.key, c.bit]))
        : undefined,
    [embedResult],
  );

  const perItemDisp = useMemo(() => {
    if (!fitness) return null;
    return fitness.kind === "protein" ? fitness.perAtomDisplacement : fitness.perVertexDisplacement;
  }, [fitness]);

  const activeCount = originalData
    ? isStructure(originalData)
      ? originalData.atoms.length
      : Math.floor(originalData.vertices.length / 3)
    : 0;

  return (
    <div className="p-6 max-w-7xl mx-auto w-full space-y-6">
      {/* Header & Tab Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e5e7eb] pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
            3D Mesh &amp; Protein PDB Provenance
          </h1>
          <p className="text-xs text-[#6b7280] mt-0.5">
            Keyed Quantization Index Modulation (QIM) over 3D atomic and vertex coordinates with Kabsch alignment.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(["embed", "extract", "analysis", "architecture", "settings"] as ActiveTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => switchTab(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                activeTab === t
                  ? "bg-[#171717] text-white"
                  : "bg-[#fafafa] text-[#6b7280] border border-[#e5e7eb] hover:text-[#171717]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* EMBED TAB */}
      {activeTab === "embed" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Input & Credentials */}
          <div className="lg:col-span-4 min-w-0 space-y-4">
            <Card className="border-[#e5e7eb] bg-white">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">1. Input Structure / Mesh</CardTitle>
                <CardDescription className="text-xs">
                  Upload `.pdb`, `.cif`, `.obj`, or ASCII `.stl` (max 10 MB) or pick a verified sample.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) void handleFile(f);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`rounded-xl border-2 border-dashed p-4 text-center cursor-pointer transition-colors ${
                    isDragging
                      ? "border-[#f97316] bg-[#fff7ed]"
                      : "border-[#e5e7eb] bg-[#fafafa] hover:border-[#d4d4d8]"
                  }`}
                >
                  <Upload className="w-5 h-5 mx-auto text-[#6b7280] mb-1.5" />
                  <p className="text-xs font-medium text-[#171717]">Drop file or click to browse</p>
                  <p className="text-[11px] text-[#6b7280] mt-0.5 font-mono">
                    Active: {sourceName} ({activeCount} {originalData && isStructure(originalData) ? "atoms" : "verts"})
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdb,.ent,.cif,.mmcif,.obj,.stl"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFile(f);
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-[#6b7280] uppercase tracking-wider">
                    RCSB &amp; Mesh Samples
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SAMPLE_STRUCTURES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => void loadSample(s.file, s.format)}
                        className={`text-left px-2.5 py-2 rounded-lg border text-xs transition-colors cursor-pointer min-w-0 ${
                          sourceName === s.file.split("/").pop()
                            ? "border-[#f97316] bg-[#fff7ed] text-[#171717]"
                            : "border-[#e5e7eb] bg-white text-[#4b5563] hover:bg-[#fafafa]"
                        }`}
                      >
                        <div className="font-medium flex items-center justify-between gap-1.5">
                          <span className="truncate">{s.label}</span>
                          <span className="font-mono text-[10px] text-[#6b7280] shrink-0">{s.atomOrVertexCount}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {loadError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {loadError}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-[#e5e7eb] bg-white">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">2. Watermark Credentials</CardTitle>
                <CardDescription className="text-xs">
                  HKDF-SHA256 derives carrier selection, QIM directions, and MAC keys in-browser.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#171717]">Owner Name</label>
                  <Input
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    placeholder="e.g. Acme Bio"
                    className="h-8 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-[#171717]">Secret Key</label>
                    <button
                      type="button"
                      onClick={generateRandomSecret}
                      className="inline-flex items-center gap-1 text-[11px] text-[#f97316] hover:underline cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Generate
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      type={showSecret ? "text" : "password"}
                      value={secret}
                      onChange={(e) => setSecret(e.target.value)}
                      className="h-8 text-xs pr-8 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6b7280] hover:text-[#171717] cursor-pointer"
                      aria-label={showSecret ? "Hide secret" : "Show secret"}
                    >
                      {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#6b7280] pt-1">
                  <span>QIM Step (Δ)</span>
                  <button
                    type="button"
                    onClick={() => switchTab("settings")}
                    className="font-mono text-[#171717] hover:text-[#f97316] underline cursor-pointer"
                  >
                    {delta.toFixed(4)} Å (edit)
                  </button>
                </div>

                {embedError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {embedError}
                  </div>
                )}

                <Button
                  onClick={() => void handleEmbed()}
                  disabled={!originalData || isEmbedding}
                  className="w-full h-9 text-xs bg-[#171717] hover:bg-[#262626] text-white"
                >
                  {isEmbedding ? "Embedding..." : "Embed watermark"}
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Right: 3D Structure / Mesh Viewer & Results */}
          <div className="lg:col-span-8 min-w-0 space-y-4">
            <StructureViewer
              structure={
                originalData && isStructure(originalData)
                  ? viewerMode === "overlay"
                    ? originalData
                    : ((embedResult?.stamped as Structure | undefined) ?? originalData)
                  : null
              }
              mesh={
                originalData && !isStructure(originalData)
                  ? viewerMode === "overlay"
                    ? originalData
                    : ((embedResult?.stamped as Mesh | undefined) ?? originalData)
                  : null
              }
              comparison={embedResult?.stamped ?? null}
              carrierKeys={carrierKeys}
              carrierBits={carrierBits}
              perAtomDisplacement={perItemDisp}
              mode={viewerMode}
              onModeChange={setViewerMode}
            />

            {embedResult && (
              <Card className="border-[#e5e7eb] bg-white">
                <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-[#171717] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-[#f97316]" />
                      <span>Watermark embedded ({embedResult.stats.carrierCount} carriers, R={embedResult.stats.repetition})</span>
                    </div>
                    <p className="text-[11px] font-mono text-[#6b7280]">
                      Payload: 0x{toHex(embedResult.payload)} · MAC: 0x{toHex(embedResult.payload.subarray(8, 12))}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={downloadStampedFile} className="h-8 text-xs gap-1.5">
                      <Download className="w-3.5 h-3.5" />
                      Download .{sourceFormat === "mmcif" ? "cif" : sourceFormat}
                    </Button>
                    <Button variant="outline" size="sm" onClick={downloadCertificate} className="h-8 text-xs gap-1.5">
                      <FileCode2 className="w-3.5 h-3.5" />
                      Certificate JSON
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {embedResult && fitness && verdict ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <MetricCard
                    title={fitness.kind === "protein" ? "Total Atoms" : "Total Vertices"}
                    value={activeCount}
                    icon={<Box className="w-4 h-4" />}
                  />
                  <MetricCard
                    title="Carriers Selected"
                    value={embedResult.stats.carrierCount}
                    subtext={`96 bits × R=${embedResult.stats.repetition}`}
                    icon={<KeyRound className="w-4 h-4" />}
                  />
                  <MetricCard
                    title="Max Displacement"
                    value={`${embedResult.stats.maxDisplacement.toFixed(4)} Å`}
                    subtext={`Bound ≤ ${(delta / 2 + 0.0005).toFixed(4)} Å`}
                    icon={<Activity className="w-4 h-4" />}
                  />
                  <MetricCard
                    title={fitness.kind === "protein" ? "All-Atom RMSD" : "Vertex RMSD"}
                    value={`${(fitness.kind === "protein" ? fitness.rmsdAll : fitness.vertexRmsd).toFixed(5)} Å`}
                    subtext="< 0.01 Å threshold"
                    icon={<ShieldCheck className="w-4 h-4" />}
                  />
                  {fitness.kind === "protein" ? (
                    <>
                      <MetricCard
                        title="φ/ψ Max Delta"
                        value={`${fitness.phiPsiMaxDeltaDeg.toFixed(3)}°`}
                        subtext={`SS changes: ${fitness.secondaryStructureChanged}`}
                      />
                      <MetricCard
                        title="Steric Clashes"
                        value={`${fitness.clashCountBefore} → ${fitness.clashCountAfter}`}
                        subtext={`Bond Δ ≤ ${fitness.bondLengthMaxDelta.toFixed(4)} Å`}
                      />
                    </>
                  ) : (
                    <>
                      <MetricCard
                        title="Normal Angle Δ"
                        value={`${fitness.maxNormalAngleDeg.toFixed(3)}°`}
                        subtext="Max triangle normal shift"
                      />
                      <MetricCard
                        title="Mesh Volume"
                        value={fitness.volumeAfter.toFixed(3)}
                        subtext={`Before: ${fitness.volumeBefore.toFixed(3)}`}
                      />
                    </>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                  <Card
                    className={`border ${
                      verdict.pass ? "border-emerald-200 bg-emerald-50/50" : "border-amber-200 bg-amber-50/50"
                    }`}
                  >
                    <CardHeader className="pb-2">
                      <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#171717]">
                        Structural Fitness Verdict: {verdict.pass ? "PASS" : "CHECK"}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 text-xs text-[#4b5563]">
                      <p>{verdict.summary}</p>
                      <ul className="space-y-1 font-mono text-[11px] text-[#6b7280]">
                        {verdict.details.map((d) => (
                          <li key={d}>• {d}</li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>

                  <Card className="border-[#e5e7eb] bg-white">
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[#171717]">96-bit Payload &amp; HMAC Tag</span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(toHex(embedResult.payload));
                            setCopiedPayload(true);
                            setTimeout(() => setCopiedPayload(false), 1500);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-[#6b7280] hover:text-[#171717] cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          {copiedPayload ? "Copied" : "Copy hex"}
                        </button>
                      </div>
                      <div className="rounded-lg bg-[#fafafa] border border-[#e5e7eb] p-2.5 font-mono text-[11px] break-all text-[#171717]">
                        {toHex(embedResult.payload)}
                      </div>
                      <div className="text-[11px] font-mono text-[#6b7280] flex justify-between">
                        <span>Owner ID: 0x{toHex(embedResult.payload.subarray(0, 4))}</span>
                        <span>MAC: 0x{toHex(embedResult.payload.subarray(8, 12))}</span>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </>
            ) : (
              <Card className="border-[#e5e7eb] bg-white">
                <CardContent className="p-5 space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#171717]">Embedding pipeline</h3>
                    <p className="mt-1 text-xs leading-5 text-[#6b7280]">
                      {pipelineState === "running"
                        ? "Running in your browser — every figure below comes from the step that just finished."
                        : pipelineState === "error"
                          ? "The run stopped. Nothing was written to the structure."
                          : "Eight steps run in your browser when you click Embed watermark. No coordinates leave this page."}
                    </p>
                  </div>
                  <PipelineStages
                    stages={EMBED_STAGES.map((st): PipelineStage => ({
                      ...st,
                      result: stageResults[st.key],
                    }))}
                    activeIndex={stageIndex}
                    state={pipelineState}
                    error={embedError}
                  />
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* EXTRACT TAB */}
      {activeTab === "extract" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Suspect & Reference Inputs */}
          <div className="lg:col-span-4 min-w-0 space-y-4">
            <Card className="border-[#e5e7eb] bg-white">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">1. Suspect Structure / Mesh</CardTitle>
                <CardDescription className="text-xs">
                  Upload a suspect file or reuse the last stamped / attacked copy.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => suspectInputRef.current?.click()}
                    className="h-8 text-xs gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload file
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!embedResult}
                    onClick={() => {
                      if (!embedResult) return;
                      setSuspectData(embedResult.stamped);
                      setSuspectName(`${sourceName.replace(/\.[^.]+$/, "")}.stamped`);
                      setVerifyResult(null);
                    }}
                    className="h-8 text-xs"
                  >
                    Use last stamped
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!attackedData}
                    onClick={() => {
                      if (!attackedData) return;
                      setSuspectData(attackedData.data);
                      setSuspectName(attackedData.name);
                      setVerifyResult(null);
                    }}
                    className="h-8 text-xs"
                  >
                    Use attacked copy from Analysis
                  </Button>
                </div>
                <input
                  ref={suspectInputRef}
                  type="file"
                  accept=".pdb,.ent,.cif,.mmcif,.obj,.stl"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleSuspectFile(f);
                  }}
                />
                <div className="rounded-lg border border-[#e5e7eb] bg-[#fafafa] px-3 py-2 text-xs font-mono text-[#171717]">
                  {suspectData ? `Suspect: ${suspectName}` : "No suspect loaded"}
                </div>
              </CardContent>
            </Card>

            <Card className="border-[#e5e7eb] bg-white">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">2. Verification Key &amp; Reference</CardTitle>
                <CardDescription className="text-xs">
                  Providing the original reference enables Kabsch superposition, making verification invariant to arbitrary 3D rotation and translation.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#171717]">Expected Owner</label>
                  <Input
                    value={extractOwner}
                    onChange={(e) => setExtractOwner(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#171717]">Secret Key</label>
                  <div className="relative">
                    <Input
                      type={showExtractSecret ? "text" : "password"}
                      value={extractSecret}
                      onChange={(e) => setExtractSecret(e.target.value)}
                      className="h-8 text-xs pr-8 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowExtractSecret((v) => !v)}
                      aria-label={showExtractSecret ? "Hide extract secret" : "Show extract secret"}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6b7280] hover:text-[#171717] cursor-pointer"
                    >
                      {showExtractSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="pt-1 space-y-2 border-t border-[#f3f4f6]">
                  <label className="text-xs font-medium text-[#171717] block">
                    Optional Reference Original (Aligned Mode)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => refInputRef.current?.click()}
                      className="h-7 text-[11px]"
                    >
                      Upload reference
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!originalData}
                      onClick={() => {
                        if (!originalData) return;
                        setRefData(originalData);
                        setRefName(sourceName);
                        setVerifyResult(null);
                      }}
                      className="h-7 text-[11px]"
                    >
                      Use last original
                    </Button>
                    {refData && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setRefData(null);
                          setRefName("");
                          setVerifyResult(null);
                        }}
                        className="h-7 text-[11px]"
                      >
                        Clear (Blind)
                      </Button>
                    )}
                  </div>
                  <input
                    ref={refInputRef}
                    type="file"
                    accept=".pdb,.ent,.cif,.mmcif,.obj,.stl"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleReferenceFile(f);
                    }}
                  />
                  <div className="text-[11px] font-mono text-[#6b7280]">
                    Mode: {refData ? `Aligned (${refName})` : "Blind (no reference)"}
                  </div>
                </div>

                {extractError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {extractError}
                  </div>
                )}

                <Button
                  type="button"
                  onClick={() => void handleRunDecoder()}
                  disabled={!suspectData || isExtracting}
                  className="w-full h-9 text-xs bg-[#171717] hover:bg-[#262626] text-white gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  {isExtracting ? "Decoding..." : "Run decoder"}
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Right: Decoder Results, Bit Grid, & Suspect Viewer */}
          <div className="lg:col-span-8 min-w-0 space-y-4">
            {!suspectData ? (
              <EmptyState
                title="No suspect structure loaded"
                description="Upload a suspect .pdb, .cif, .obj, or .stl file on the left, or click Use last stamped to run blind or Kabsch-aligned extraction."
                icon={<ShieldCheck className="w-6 h-6" />}
              />
            ) : !verifyResult ? (
              <Card className="border-[#e5e7eb] bg-white">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-semibold">96-bit QIM Decoder Preview</CardTitle>
                  <CardDescription className="text-xs">
                    This diagram is only an illustration. Run the decoder to replay the real verification on your file.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-8 sm:grid-cols-12 gap-1">
                    {Array.from({ length: 96 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-5 rounded border border-[#e5e7eb] bg-[#fafafa] flex items-center justify-center font-mono text-[10px] text-[#a1a1aa]"
                      >
                        ·
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs text-[#6b7280]">
                      Ready to decode <span className="font-mono text-[#171717]">{suspectName}</span>
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void handleRunDecoder()}
                      disabled={isExtracting}
                      className="h-8 text-xs bg-[#171717] text-white gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Run decoder
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* Verdict Banner */}
                <div
                  className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4 ${
                    verifyResult.verdict === "VERIFIED"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : verifyResult.verdict === "TAMPERED"
                      ? "border-amber-200 bg-amber-50 text-amber-900"
                      : "border-[#e5e7eb] bg-[#fafafa] text-[#52525b]"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {verifyResult.verdict === "VERIFIED" ? (
                      <ShieldCheck className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
                    ) : verifyResult.verdict === "TAMPERED" ? (
                      <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
                    ) : (
                      <ShieldAlert className="w-5 h-5 text-[#6b7280] mt-0.5 shrink-0" />
                    )}
                    <div>
                      <div className="text-sm font-semibold tracking-tight">
                        Verdict: {verifyResult.verdict}
                      </div>
                      <p className="text-xs mt-0.5 opacity-90">{verifyResult.reason}</p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-md border border-current/20 font-mono text-[11px] uppercase">
                    {verifyResult.mode === "aligned" ? "Kabsch-aligned" : "Blind"}
                  </span>
                </div>

                {/* Metrics Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <MetricCard
                    title="Decoded Owner ID"
                    value={`0x${toHex(verifyResult.payload.subarray(0, 4))}`}
                    subtext={verifyResult.ownerIdMatches ? "Matches expected" : "Owner mismatch"}
                  />
                  <MetricCard
                    title="MAC Valid"
                    value={verifyResult.macValid ? "YES" : "NO"}
                    subtext={`BER ${(verifyResult.bitErrorRate * 100).toFixed(1)}%`}
                  />
                  <MetricCard
                    title="Carriers Found"
                    value={`${verifyResult.carriersFound}/${verifyResult.carriersExpected}`}
                    subtext={`${verifyResult.missingCarrierKeys.length} erased`}
                  />
                  <MetricCard
                    title="Confidence"
                    value={`${(verifyResult.confidence * 100).toFixed(1)}%`}
                    subtext={decodedTimestampStr}
                  />
                </div>

                {/* Confidence Gauge & Aligned Diagnostics */}
                <Card className="border-[#e5e7eb] bg-white">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#171717]">Soft Lattice Confidence</span>
                      <span className="font-mono text-[#6b7280]">
                        {(verifyResult.confidence * 100).toFixed(1)}% · Timestamp: {decodedTimestampStr}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#f4f4f5] overflow-hidden">
                      <div
                        className="h-full bg-[#f97316] transition-all"
                        style={{ width: `${Math.round(verifyResult.confidence * 100)}%` }}
                      />
                    </div>
                    {verifyResult.mode === "aligned" && verifyResult.alignment && (
                      <div className="pt-2 border-t border-[#f3f4f6] grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono text-[#4b5563]">
                        <div>
                          Rotation: <span className="text-[#171717]">{verifyResult.alignment.rotationAngleDeg.toFixed(2)}°</span>
                        </div>
                        <div>
                          Translation:{" "}
                          <span className="text-[#171717]">
                            [{verifyResult.alignment.translation.map((v) => v.toFixed(2)).join(", ")}] Å
                          </span>
                        </div>
                        <div>
                          Superposed RMSD:{" "}
                          <span className="text-[#171717]">
                            {verifyResult.alignment.rmsdAfterSuperposition.toFixed(5)} Å
                          </span>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* 96-bit Grid Visual */}
                <Card className="border-[#e5e7eb] bg-white">
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#171717]">
                        96-Bit Payload Grid (Coloured by Soft Confidence, Erasures Hatched)
                      </CardTitle>
                      <span className="text-[11px] font-mono text-[#6b7280]">
                        Payload: 0x{toHex(verifyResult.payload)}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-8 sm:grid-cols-12 gap-1">
                      {verifyResult.bits.map((b, idx) => {
                        const erased = verifyResult.bitErased[idx];
                        const conf = verifyResult.bitConfidences[idx] ?? 0;
                        return (
                          <div
                            key={idx}
                            title={`Bit ${idx}: ${erased ? "ERASED" : `${b} (conf ${(conf * 100).toFixed(0)}%)`}`}
                            style={
                              erased
                                ? {
                                    backgroundImage:
                                      "repeating-linear-gradient(45deg, #fee2e2, #fee2e2 3px, #fecaca 3px, #fecaca 6px)",
                                  }
                                : {
                                    backgroundColor:
                                      b === 1
                                        ? `rgba(249, 115, 22, ${0.2 + 0.75 * conf})`
                                        : `rgba(23, 23, 23, ${0.1 + 0.65 * conf})`,
                                  }
                            }
                            className={`h-6 rounded border text-[10px] font-mono flex items-center justify-center ${
                              erased
                                ? "border-red-300 text-red-700"
                                : b === 1 || conf > 0.6
                                ? "border-black/10 text-white font-semibold"
                                : "border-[#e5e7eb] text-[#171717]"
                            }`}
                          >
                            {erased ? "?" : b}
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>

                {/* Suspect 3D Viewer */}
                <StructureViewer
                  structure={isStructure(suspectData) ? suspectData : null}
                  mesh={!isStructure(suspectData) ? suspectData : null}
                  carrierKeys={foundCarrierSet}
                  missingCarrierKeys={missingCarrierSet}
                  carrierFoundColor="#16a34a"
                  mode={extractViewerMode}
                  onModeChange={setExtractViewerMode}
                />
              </>
            )}
          </div>
        </div>
      )}

      {activeTab === "analysis" && (
        <MeshAnalysisTab
          originalData={originalData}
          sourceName={sourceName}
          embedResult={embedResult}
          fitness={fitness}
          owner={owner}
          secret={secret}
          delta={delta}
          onSendToExtract={(name, attacked, refOriginal, usedOwner, usedSecret, usedDelta) => {
            setAttackedData({ name, data: attacked });
            setSuspectName(name);
            setSuspectData(attacked);
            setRefName(sourceName);
            setRefData(refOriginal);
            setExtractOwner(usedOwner);
            setExtractSecret(usedSecret);
            setDelta(usedDelta);
            setVerifyResult(null);
            setExtractError(null);
            switchTab("extract");
          }}
        />
      )}

      {activeTab === "architecture" && (
        <div className="space-y-6">
          {/* Animated Pipeline Diagram */}
          <Card className="border-[#e5e7eb] bg-white">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#f97316]" strokeWidth={1.5} />
                Keyed QIM Coordinate Watermarking Pipeline
              </CardTitle>
              <CardDescription className="text-xs">
                Deterministic cryptographic key derivation paired with sub-millialign 3D lattice modulation and optional Kabsch pose recovery.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-5 space-y-5">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#6b7280] mb-2">
                  Embed Path (Browser WebCrypto)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 items-stretch">
                  {[
                    { step: "1. Secret", sub: "User passphrase", accent: false },
                    { step: "2. HKDF-SHA256", sub: "selection / dir / MAC keys", accent: true },
                    { step: "3. Carrier Select", sub: "HMAC(selKey, atomKey)", accent: false },
                    { step: "4. 96-bit Payload", sub: "owner + ts + 32b MAC", accent: false },
                    { step: "5. QIM Lattice", sub: "dithered step Δ along dir", accent: true },
                    { step: "6. 3-Dec Round", sub: "PDB %8.3f safe (Δ/4 > 0.0005)", accent: false },
                    { step: "7. Stamped File", sub: "PDB / mmCIF / OBJ / STL", accent: false },
                  ].map((node, i) => (
                    <div
                      key={node.step}
                      style={{ animationDelay: `${i * 180}ms` }}
                      className={`relative rounded-lg border p-2.5 flex flex-col justify-between transition-all ${
                        node.accent
                          ? "border-[#f97316] bg-[#fff7ed]"
                          : "border-[#e5e7eb] bg-[#fafafa]"
                      }`}
                    >
                      <div className="text-[11px] font-semibold text-[#171717]">{node.step}</div>
                      <div className="text-[10px] font-mono text-[#6b7280] mt-1 leading-snug">{node.sub}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#6b7280] mb-2">
                  Verify Path (Blind or Reference-Aligned)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2 items-stretch">
                  {[
                    { step: "1. Suspect Structure", sub: "PDB / mmCIF / OBJ / STL" },
                    { step: "2. Optional Kabsch", sub: "3x3 SVD pose alignment if ref given" },
                    { step: "3. Re-derive Carriers", sub: "By atomKey / vertex index" },
                    { step: "4. QIM + Majority Vote", sub: "R-fold soft confidence decode" },
                    { step: "5. MAC & Verdict", sub: "VERIFIED / TAMPERED / NOT_FOUND" },
                  ].map((node) => (
                    <div
                      key={node.step}
                      className="rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-2.5 flex flex-col justify-between"
                    >
                      <div className="text-[11px] font-semibold text-[#171717]">{node.step}</div>
                      <div className="text-[10px] font-mono text-[#6b7280] mt-1 leading-snug">{node.sub}</div>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Honest Threat Model & Limits */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border-[#e5e7eb] bg-white">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2 text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  What It Survives
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-[#6b7280] space-y-1.5 leading-relaxed">
                <p>• <strong className="text-[#171717]">Rigid motion (rotation + translation):</strong> recovered in aligned mode via Kabsch superposition against the original structure.</p>
                <p>• <strong className="text-[#171717]">Atom/line reordering &amp; serial renumbering:</strong> carriers are keyed by <code className="font-mono">atomKey</code> (chain, residue, atom name), not file row index.</p>
                <p>• <strong className="text-[#171717]">Partial deletion / cropping:</strong> R-fold repetition + majority voting tolerates missing chains or cropped atom subsets.</p>
                <p>• <strong className="text-[#171717]">Format conversion &amp; small noise:</strong> PDB ↔ mmCIF round-trips and coordinate noise well below Δ/2.</p>
              </CardContent>
            </Card>

            <Card className="border-[#e5e7eb] bg-white">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2 text-amber-700">
                  <AlertTriangle className="w-4 h-4" />
                  Threat Model &amp; Honest Limits
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-[#6b7280] space-y-1.5 leading-relaxed">
                <p>• <strong className="text-[#171717]">2-decimal coordinate rounding (0.01 Å):</strong> erases a 0.006 Å QIM lattice completely.</p>
                <p>• <strong className="text-[#171717]">Heavy noise or structural re-refinement:</strong> molecular dynamics, energy minimization, or experimental jitter (~0.1 Å) shifts atoms across lattice boundaries.</p>
                <p>• <strong className="text-[#171717]">Non-blind alignment requirement:</strong> blind mode assumes the coordinate frame is unchanged; surviving arbitrary rotation/translation requires the original reference file.</p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {activeTab === "settings" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-7 min-w-0 border-[#e5e7eb] bg-white">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#f97316]" />
                3D Structure &amp; Mesh Studio Defaults
              </CardTitle>
              <CardDescription className="text-xs">
                Settings persist locally in your browser and apply to Embed, Extract, and the Attack Lab.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#171717]">QIM Lattice Step Δ (Å)</label>
                  <span className="text-xs font-mono text-[#f97316] font-semibold">{delta.toFixed(4)} Å</span>
                </div>
                <input
                  type="range"
                  min={0.004}
                  max={0.02}
                  step={0.001}
                  value={delta}
                  onChange={(e) => setDelta(Number(e.target.value))}
                  className="w-full accent-[#f97316]"
                />
                <p className="text-[11px] text-[#6b7280]">
                  Must satisfy Δ/4 &gt; 0.0005 Å so 3-decimal PDB rounding (%8.3f) cannot flip bits.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-[#171717] block mb-1.5">Redundancy R (Carriers / Bit)</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["auto", 3, 4, 5, 6, 8] as Array<"auto" | number>).map((r) => (
                      <button
                        key={String(r)}
                        type="button"
                        onClick={() => setRepetitionSetting(r)}
                        className={`px-2.5 py-2 rounded-lg border text-xs font-mono cursor-pointer transition-colors ${
                          repetitionSetting === r
                            ? "border-[#171717] bg-[#171717] text-[#ffffff]"
                            : "border-[#e5e7eb] bg-[#fafafa] text-[#171717] hover:bg-[#ffffff]"
                        }`}
                      >
                        {r === "auto" ? "Auto" : `R=${r}`}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-[#171717] block mb-1.5">Default 3D Viewer Mode</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ["structure", "Structure"],
                        ["carriers", "Carriers"],
                        ["heatmap", "Heatmap"],
                        ["overlay", "Overlay"],
                      ] as Array<[ViewerMode, string]>
                    ).map(([m, lbl]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setDefaultViewerMode(m);
                          setViewerMode(m);
                        }}
                        className={`px-2.5 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                          defaultViewerMode === m
                            ? "border-[#171717] bg-[#171717] text-[#ffffff]"
                            : "border-[#e5e7eb] bg-[#fafafa] text-[#171717] hover:bg-[#ffffff]"
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center justify-between p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] cursor-pointer">
                  <div>
                    <div className="text-xs font-medium text-[#171717]">Exclude Hydrogen Atoms (element H)</div>
                    <div className="text-[11px] text-[#6b7280]">Recommended: avoids shifting proton positions</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={excludeHydrogens}
                    onChange={(e) => setExcludeHydrogens(e.target.checked)}
                    className="accent-[#f97316] w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] cursor-pointer">
                  <div>
                    <div className="text-xs font-medium text-[#171717]">Exclude Solvent Waters (resName HOH)</div>
                    <div className="text-[11px] text-[#6b7280]">Recommended: solvent waters are frequently stripped</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={excludeWaters}
                    onChange={(e) => setExcludeWaters(e.target.checked)}
                    className="accent-[#f97316] w-4 h-4"
                  />
                </label>
              </div>

              <div className="pt-2 flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  onClick={() => {
                    setDelta(DEFAULT_QIM_DELTA);
                    setRepetitionSetting("auto");
                    setExcludeHydrogens(true);
                    setExcludeWaters(true);
                    setDefaultViewerMode("structure");
                    setViewerMode("structure");
                  }}
                >
                  Reset to Defaults
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5 min-w-0 border-[#e5e7eb] bg-white">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Active Configuration</CardTitle>
              <CardDescription className="text-xs">Current lattice &amp; carrier bounds</CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b border-[#f3f4f6]">
                <span className="text-[#6b7280]">Payload size</span>
                <span className="font-mono text-[#171717]">96 bits (12 bytes)</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#f3f4f6]">
                <span className="text-[#6b7280]">Max per-atom shift (Δ/2)</span>
                <span className="font-mono text-[#171717]">±{(delta / 2).toFixed(4)} Å</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#f3f4f6]">
                <span className="text-[#6b7280]">Redundancy R</span>
                <span className="font-mono text-[#171717]">
                  {repetitionSetting === "auto" ? "Auto (max(3, floor(N/96)))" : `Fixed R=${repetitionSetting}`}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#6b7280]">Excluded carriers</span>
                <span className="font-mono text-[#171717]">
                  {[excludeHydrogens ? "H" : null, excludeWaters ? "HOH" : null].filter(Boolean).join(", ") || "None"}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function MeshStegoPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#6b7280]">Loading studio...</div>}>
      <MeshStegoContent />
    </Suspense>
  );
}
