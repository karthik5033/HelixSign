"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Download,
  Eye,
  EyeOff,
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
import { NetworkViewer3D, type NetworkViewerMode } from "@/components/model-fingerprint/NetworkViewer3D";
import { TensorHeatmap } from "@/components/model-fingerprint/TensorHeatmap";
import { MarginHistogram } from "@/components/model-fingerprint/MarginHistogram";
import { LayerTable } from "@/components/model-fingerprint/LayerTable";
import {
  MAX_SAFETENSORS_BYTES,
  parseSafetensors,
  serializeSafetensors,
  type SafetensorsFile,
} from "@/lib/safetensors";
import {
  MODEL_DEFAULT_MARGIN,
  MODEL_TOTAL_PROJECTIONS,
  buildProjectionVector,
  deriveModelSubkeys,
  embedFingerprint,
  extractFingerprint,
  select2dTensorNames,
  type EmbedFingerprintResult,
  type ExtractFingerprintResult,
} from "@/lib/modelFingerprint";
import { evaluate, type DigitsTestSet, type MlpEvalResult } from "@/lib/mlpInference";
import {
  runModelAttackMatrix,
  type ModelAttackRow,
  type OfflineAttackJsonRow,
} from "@/lib/modelAttacks";

type ActiveTab = "embed" | "verify" | "analysis" | "architecture" | "settings";

function MiniConfusionMatrix({ matrix, title }: { matrix: number[][]; title: string }) {
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-mono text-[#6b7280]">{title}</div>
      <div className="overflow-x-auto">
        <table className="text-[9px] font-mono border-collapse">
          <tbody>
            {matrix.map((row, r) => (
              <tr key={r}>
                {row.map((val, c) => (
                  <td
                    key={c}
                    title={`Actual ${r} -> Pred ${c}: ${val}`}
                    className={`w-5 h-5 text-center border border-[#e5e7eb] ${
                      r === c
                        ? val > 0
                          ? "bg-[#fff7ed] text-[#ea580c] font-semibold"
                          : "bg-white text-[#9ca3af]"
                        : val > 0
                        ? "bg-red-50 text-red-700 font-semibold"
                        : "bg-[#fafafa] text-[#d1d5db]"
                    }`}
                  >
                    {val}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ModelAttackSvgChart({
  title,
  subtitle,
  series,
  yUnit,
  yMax,
}: {
  title: string;
  subtitle: string;
  series: Array<{ label: string; value: number; verdict: string }>;
  yUnit: string;
  yMax: number;
}) {
  const W = 520;
  const H = 210;
  const pad = { top: 20, right: 20, bottom: 38, left: 48 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const n = Math.max(1, series.length - 1);

  const pts = series.map((s, i) => ({
    x: pad.left + (i / n) * plotW,
    y: pad.top + plotH - (Math.max(0, Math.min(yMax, s.value)) / yMax) * plotH,
    ...s,
  }));
  const pathD = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");

  return (
    <Card className="border-[#e5e7eb] bg-white">
      <CardHeader className="pb-2">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#171717]">{title}</CardTitle>
        <CardDescription className="text-[11px]">{subtitle}</CardDescription>
      </CardHeader>
      <CardContent>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={title}>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const y = pad.top + plotH - f * plotH;
            const v = f * yMax;
            return (
              <g key={f}>
                <line x1={pad.left} y1={y} x2={pad.left + plotW} y2={y} stroke="#e5e7eb" />
                <text x={pad.left - 6} y={y + 3} textAnchor="end" className="font-mono" fontSize="9.5" fill="#6b7280">
                  {yMax <= 1 ? v.toFixed(2) : Math.round(v)}
                  {yUnit}
                </text>
              </g>
            );
          })}
          {pts.map((p) => (
            <text
              key={p.label}
              x={p.x}
              y={pad.top + plotH + 16}
              textAnchor="middle"
              className="font-mono"
              fontSize="9"
              fill="#6b7280"
            >
              {p.label}
            </text>
          ))}
          {pathD && <path d={pathD} fill="none" stroke="#f97316" strokeWidth="2.2" />}
          {pts.map((p) => (
            <g key={p.label}>
              <circle
                cx={p.x}
                cy={p.y}
                r="4"
                fill={p.verdict === "VERIFIED" ? "#f97316" : "#ffffff"}
                stroke={p.verdict === "VERIFIED" ? "#f97316" : "#171717"}
                strokeWidth="2"
              />
              <text x={p.x} y={p.y - 8} textAnchor="middle" className="font-mono" fontSize="9" fill="#171717">
                {yMax <= 1 ? p.value.toFixed(2) : `${Math.round(p.value)}${yUnit}`}
              </text>
            </g>
          ))}
        </svg>
      </CardContent>
    </Card>
  );
}

const FINGERPRINT_STAGES: Array<{ key: string; label: string; hint: string }> = [
  { key: "tensors", label: "Select weight matrices", hint: "Every 2-D float tensor in the checkpoint; biases are left alone." },
  { key: "keys", label: "Derive subkeys", hint: "HKDF-SHA256 over the secret: a projection key and a MAC key." },
  { key: "payload", label: "Build the payload", hint: "64 bits: owner ID and a truncated HMAC tag." },
  { key: "projections", label: "Build projection carriers", hint: "Keyed sparse +/-1 vectors (64 x k=64), one per payload bit." },
  { key: "solve", label: "Embed to the margin", hint: "Joint least-squares active-set solve until every projection clears the margin." },
  { key: "write", label: "Write back as float32", hint: "Round-trips each tensor and measures the distortion it cost." },
  { key: "carriers", label: "Map touched weights", hint: "Replays the projection indices so the 3D view can show them." },
  { key: "eval", label: "Re-run the test set", hint: "Scores the fingerprinted model on the bundled digits split." },
];

function ModelFingerprintContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlTab = (searchParams.get("tab") as ActiveTab) || "embed";
  const [activeTab, setActiveTab] = useState<ActiveTab>(
    ["embed", "verify", "analysis", "architecture", "settings"].includes(urlTab) ? urlTab : "embed",
  );

  useEffect(() => {
    if (["embed", "verify", "analysis", "architecture", "settings"].includes(urlTab)) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const switchTab = (t: ActiveTab) => {
    setActiveTab(t);
    router.replace(t === "embed" ? "/model-fingerprint" : `/model-fingerprint?tab=${t}`);
  };

  // Settings (persisted)
  const [margin, setMargin] = useState<number>(MODEL_DEFAULT_MARGIN);
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = globalThis.localStorage?.getItem("helixsign-model-settings");
      if (raw) {
        const s = JSON.parse(raw);
        if (typeof s.margin === "number" && s.margin >= 0.02 && s.margin <= 0.15) setMargin(s.margin);
      }
    } catch {
      // ignore
    } finally {
      setSettingsLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!settingsLoaded) return;
    try {
      globalThis.localStorage?.setItem("helixsign-model-settings", JSON.stringify({ margin }));
    } catch {
      // ignore
    }
  }, [margin, settingsLoaded]);

  // Bundled Digits MLP assets
  const [digitsTest, setDigitsTest] = useState<DigitsTestSet | null>(null);
  const [offlineResults, setOfflineResults] = useState<{ attacks: OfflineAttackJsonRow[] } | null>(null);

  // Embed state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [modelName, setModelName] = useState<string>("baseline.safetensors");
  const [isBundledModel, setIsBundledModel] = useState<boolean>(true);
  const [baselineFile, setBaselineFile] = useState<SafetensorsFile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [owner, setOwner] = useState<string>("Acme Bio");
  const [secret, setSecret] = useState<string>("helixsign-model-demo-key");
  const [showSecret, setShowSecret] = useState<boolean>(false);

  const [isEmbedding, setIsEmbedding] = useState<boolean>(false);
  const [stageIndex, setStageIndex] = useState<number>(0);
  const [stageResults, setStageResults] = useState<Record<string, string>>({});
  const [pipelineState, setPipelineState] = useState<PipelineState>("idle");
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [embedResult, setEmbedResult] = useState<EmbedFingerprintResult | null>(null);
  const [touchedIndices, setTouchedIndices] = useState<Set<number>>(new Set());
  const [evalBefore, setEvalBefore] = useState<MlpEvalResult | null>(null);
  const [evalAfter, setEvalAfter] = useState<MlpEvalResult | null>(null);
  const [viewerMode, setViewerMode] = useState<NetworkViewerMode>("weights");

  // Verify state
  const verifyInputRef = useRef<HTMLInputElement>(null);
  const [suspectName, setSuspectName] = useState<string>("");
  const [suspectFile, setSuspectFile] = useState<SafetensorsFile | null>(null);
  const [verifySecret, setVerifySecret] = useState<string>("helixsign-model-demo-key");
  const [showVerifySecret, setShowVerifySecret] = useState<boolean>(false);
  const [verifyOwner, setVerifyOwner] = useState<string>("Acme Bio");
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<ExtractFingerprintResult | null>(null);
  const [cleanBaselineMargins, setCleanBaselineMargins] = useState<number[] | null>(null);

  // Robustness Lab state
  const [isRunningLab, setIsRunningLab] = useState<boolean>(false);
  const [labError, setLabError] = useState<string | null>(null);
  const [attackRows, setAttackRows] = useState<ModelAttackRow[]>([]);
  const [selectedAttackIdx, setSelectedAttackIdx] = useState<number | null>(null);
  const [labUsedDemo, setLabUsedDemo] = useState<boolean>(false);
  const [labFingerprinted, setLabFingerprinted] = useState<SafetensorsFile | null>(null);
  const [labBaseline, setLabBaseline] = useState<SafetensorsFile | null>(null);
  const [labCleanMargins, setLabCleanMargins] = useState<number[] | null>(null);
  const [selectedAttackMargins, setSelectedAttackMargins] = useState<number[] | null>(null);

  async function loadBundledModel() {
    setLoadError(null);
    try {
      const [sfRes, testRes, resRes] = await Promise.all([
        fetch("/samples/model/baseline.safetensors"),
        fetch("/samples/model/digits_test.json"),
        fetch("/samples/model/results.json"),
      ]);
      if (!sfRes.ok) throw new Error(`Failed to fetch baseline.safetensors (${sfRes.status})`);
      const buf = await sfRes.arrayBuffer();
      const parsed = parseSafetensors(buf);
      const testJson = (await testRes.json()) as DigitsTestSet;
      const resultsJson = await resRes.json();

      setBaselineFile(parsed);
      setModelName("baseline.safetensors (Digits MLP)");
      setIsBundledModel(true);
      setDigitsTest(testJson);
      setOfflineResults(resultsJson);
      setEmbedResult(null);
      setEvalBefore(evaluate(parsed, testJson));
      setEvalAfter(null);
      setTouchedIndices(new Set());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load bundled model.");
    }
  }

  useEffect(() => {
    void loadBundledModel();
  }, []);

  async function handleModelUpload(file: File) {
    setLoadError(null);
    if (file.size > MAX_SAFETENSORS_BYTES) {
      setLoadError(`File too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Max is 200 MB.`);
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseSafetensors(buf);
      setBaselineFile(parsed);
      setModelName(file.name);
      setIsBundledModel(false);
      setEmbedResult(null);
      setEvalBefore(null);
      setEvalAfter(null);
      setTouchedIndices(new Set());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to parse safetensors file.");
    }
  }

  function generateSecret() {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    const hex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    setSecret(hex);
  }

  async function handleEmbed() {
    if (!baselineFile) return;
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
      const res = await embedFingerprint(baselineFile, {
        owner: owner.trim(),
        secret,
        margin,
        onPhase: mark,
      });
      const { projKey } = await deriveModelSubkeys(secret);
      const set = new Set<number>();
      for (let j = 0; j < MODEL_TOTAL_PROJECTIONS; j++) {
        const { indices } = await buildProjectionVector(projKey, j, res.stats.weightCount);
        for (let m = 0; m < indices.length; m++) set.add(indices[m]);
      }
      setTouchedIndices(set);
      await mark("carriers", `${set.size.toLocaleString()} weights touched`);

      if (isBundledModel && digitsTest) {
        const after = evaluate(res.file, digitsTest);
        setEvalAfter(after);
        await mark("eval", `${(after.accuracy * 100).toFixed(2)}% accuracy`);
      } else {
        setEvalAfter(null);
        await mark("eval", "no bundled test set");
      }

      // Last, so the pipeline readout stays up for its own final steps.
      setEmbedResult(res);
      setViewerMode("carriers");

      setSuspectFile(res.file);
      setSuspectName(`${modelName.replace(/\s*\(.*\)/, "").replace(/\.safetensors$/, "")}.fingerprinted.safetensors`);
      setVerifyOwner(owner.trim());
      setVerifySecret(secret);
      setVerifyResult(null);
      setPipelineState("done");
    } catch (err) {
      setEmbedError(err instanceof Error ? err.message : "Fingerprinting failed.");
      setPipelineState("error");
    } finally {
      setIsEmbedding(false);
    }
  }

  function downloadFingerprinted() {
    if (!embedResult) return;
    const buf = serializeSafetensors(embedResult.file);
    const blob = new Blob([buf], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${modelName.replace(/\s*\(.*\)/, "").replace(/\.safetensors$/, "")}.fingerprinted.safetensors`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadCertificate() {
    if (!embedResult) return;
    const cert = {
      schema: "HelixSign-ModelFP-Certificate-v1",
      sourceFile: modelName,
      owner: owner.trim(),
      ownerIdHex: embedResult.payloadHex.slice(0, 8),
      macTagHex: embedResult.payloadHex.slice(8, 16),
      margin,
      weightCount: embedResult.stats.weightCount,
      changedWeights: embedResult.stats.changedWeights,
      maxAbsDelta: embedResult.stats.maxAbsDelta,
      relL2: embedResult.stats.relL2,
      tensorsTouched: embedResult.stats.tensorsTouched,
      accuracyBefore: evalBefore?.accuracy ?? null,
      accuracyAfter: evalAfter?.accuracy ?? null,
    };
    const blob = new Blob([JSON.stringify(cert, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${modelName.replace(/\s*\(.*\)/, "").replace(/\.safetensors$/, "")}.certificate.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleVerifyUpload(file: File) {
    setVerifyError(null);
    if (file.size > MAX_SAFETENSORS_BYTES) {
      setVerifyError("File exceeds 200 MB limit.");
      return;
    }
    try {
      const parsed = parseSafetensors(await file.arrayBuffer());
      setSuspectFile(parsed);
      setSuspectName(file.name);
      setVerifyResult(null);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : "Failed to parse safetensors file.");
    }
  }

  async function loadPythonFingerprintedSample() {
    setVerifyError(null);
    try {
      const res = await fetch("/samples/model/fingerprinted.safetensors");
      const parsed = parseSafetensors(await res.arrayBuffer());
      setSuspectFile(parsed);
      setSuspectName("fingerprinted.safetensors (Python sample)");
      setVerifyOwner("Acme Bio");
      setVerifySecret("helixsign-model-demo-key");
      setVerifyResult(null);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : "Failed to load sample.");
    }
  }

  async function handleRunDecoder() {
    if (!suspectFile) return;
    if (!verifySecret.trim()) {
      setVerifyError("Secret key is required.");
      return;
    }
    setIsVerifying(true);
    setVerifyError(null);
    try {
      const res = await extractFingerprint(suspectFile, {
        secret: verifySecret,
        expectedOwner: verifyOwner.trim() ? verifyOwner.trim() : undefined,
      });
      setVerifyResult(res);
      if (embedResult) {
        const cleanExt = await extractFingerprint(embedResult.file, { secret: verifySecret });
        setCleanBaselineMargins(cleanExt.margins);
      } else {
        setCleanBaselineMargins(null);
      }
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : "Decoding failed.");
    } finally {
      setIsVerifying(false);
    }
  }

  async function handleRunAttackLab() {
    setIsRunningLab(true);
    setLabError(null);
    setSelectedAttackIdx(null);
    try {
      let base = baselineFile;
      let testSet = digitsTest;
      let offRes = offlineResults;

      if (!base || !testSet || !isBundledModel) {
        const [sfRes, tRes, rRes] = await Promise.all([
          fetch("/samples/model/baseline.safetensors"),
          fetch("/samples/model/digits_test.json"),
          fetch("/samples/model/results.json"),
        ]);
        base = parseSafetensors(await sfRes.arrayBuffer());
        testSet = (await tRes.json()) as DigitsTestSet;
        offRes = await rRes.json();
      }

      let fp = embedResult?.file ?? null;
      let activeOwner = owner.trim();
      let activeSecret = secret;
      let demo = false;

      if (!fp || !isBundledModel) {
        demo = true;
        activeOwner = "Acme Bio";
        activeSecret = "helixsign-model-demo-key";
        const emb = await embedFingerprint(base, { owner: activeOwner, secret: activeSecret, margin });
        fp = emb.file;
      }

      const rows = await runModelAttackMatrix(fp, base, testSet, activeSecret, {
        expectedOwner: activeOwner,
        offlineAttacks: offRes?.attacks,
      });
      const cleanExt = await extractFingerprint(fp, { secret: activeSecret });

      setLabUsedDemo(demo);
      setLabBaseline(base);
      setLabFingerprinted(fp);
      setLabCleanMargins(cleanExt.margins);
      setAttackRows(rows);
      if (rows.length > 0) {
        setSelectedAttackIdx(0);
        setSelectedAttackMargins(cleanExt.margins);
      }
    } catch (err) {
      setLabError(err instanceof Error ? err.message : "Attack matrix failed.");
    } finally {
      setIsRunningLab(false);
    }
  }

  async function handleSelectAttackRow(idx: number) {
    setSelectedAttackIdx(idx);
    const row = attackRows[idx];
    if (row?.attackedFile) {
      const probeSec = row.attack === "wrong_key" ? "wrong-key" : labUsedDemo ? "helixsign-model-demo-key" : secret;
      const ext = await extractFingerprint(row.attackedFile, { secret: probeSec });
      setSelectedAttackMargins(ext.margins);
    } else {
      setSelectedAttackMargins(null);
    }
  }

  const pruneSeries = useMemo(
    () =>
      attackRows
        .filter((r) => r.attack === "prune_magnitude")
        .map((r) => ({ label: r.params.replace("fraction=", ""), value: r.accuracy * 100, verdict: r.verdict })),
    [attackRows],
  );
  const noiseMarginSeries = useMemo(
    () =>
      attackRows
        .filter((r) => r.attack === "gaussian_noise")
        .map((r) => ({ label: r.params.replace("sigma=", ""), value: Math.max(0, r.minMargin), verdict: r.verdict })),
    [attackRows],
  );
  const selectedAttackRow = selectedAttackIdx !== null ? attackRows[selectedAttackIdx] ?? null : null;

  return (
    <div className="p-6 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e7eb] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-[#171717]">AI Model Weights Fingerprinting</h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#fff7ed] text-[#ea580c] border border-[#fed7aa]">
              Safetensors · White-Box
            </span>
          </div>
          <p className="text-xs text-[#6b7280] mt-1">
            Keyed spread-spectrum projection watermarking for neural network weights (.safetensors) with min-L2 embedding.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["embed", "Embed"],
              ["verify", "Verify"],
              ["analysis", "Robustness Lab"],
              ["architecture", "Architecture"],
              ["settings", "Settings"],
            ] as Array<[ActiveTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => switchTab(id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                activeTab === id
                  ? "bg-[#171717] text-white"
                  : "bg-white border border-[#e5e7eb] text-[#6b7280] hover:text-[#171717]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: EMBED */}
      {activeTab === "embed" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 min-w-0 space-y-4">
            <Card className="border-[#e5e7eb] bg-white">
              <CardHeader className="pb-3 border-b border-[#e5e7eb]">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#f97316]" />
                  1. Model Checkpoint (.safetensors)
                </CardTitle>
                <CardDescription className="text-xs">
                  F32 / F16 / BF16 supported up to 200 MB. Runs locally in WebCrypto.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4 space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".safetensors"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleModelUpload(f);
                  }}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs gap-1.5 flex-1"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload .safetensors
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={loadBundledModel} className="text-xs">
                    Bundled Digits MLP
                  </Button>
                </div>
                <div className="text-[11px] font-mono text-[#6b7280] bg-[#fafafa] border border-[#e5e7eb] rounded px-2.5 py-1.5">
                  Loaded: <span className="text-[#171717]">{modelName}</span>
                </div>
                {!isBundledModel && (
                  <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                    Uploaded model has no bundled test set — accuracy cannot be measured in the browser.
                  </div>
                )}
                {loadError && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2">{loadError}</div>
                )}

                <div className="space-y-1 pt-1">
                  <label className="text-xs font-medium text-[#171717]">Owner Attribution</label>
                  <Input value={owner} onChange={(e) => setOwner(e.target.value)} className="text-xs h-8" />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-[#171717]">Secret Key</label>
                    <button
                      type="button"
                      onClick={generateSecret}
                      className="text-[11px] text-[#f97316] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <KeyRound className="w-3 h-3" />
                      Random
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      type={showSecret ? "text" : "password"}
                      value={secret}
                      onChange={(e) => setSecret(e.target.value)}
                      className="text-xs h-8 font-mono pr-8"
                    />
                    <button
                      type="button"
                      aria-label={showSecret ? "Hide secret key" : "Show secret key"}
                      onClick={() => setShowSecret((v) => !v)}
                      className="absolute right-2 top-2 text-[#6b7280]"
                    >
                      {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#6b7280] pt-1">
                  <span>Target Margin (from Settings)</span>
                  <span className="font-mono text-[#171717]">m = {margin.toFixed(3)}</span>
                </div>

                {embedError && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2">{embedError}</div>
                )}

                <Button
                  onClick={handleEmbed}
                  disabled={!baselineFile || isEmbedding}
                  className="w-full bg-[#f97316] hover:bg-[#ea580c] text-white h-9 text-xs gap-1.5"
                >
                  {isEmbedding ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  {isEmbedding ? "Fingerprinting..." : "Fingerprint weights"}
                </Button>

                {embedResult && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Button variant="outline" size="sm" onClick={downloadFingerprinted} className="text-xs gap-1">
                      <Download className="w-3.5 h-3.5" />
                      .safetensors
                    </Button>
                    <Button variant="outline" size="sm" onClick={downloadCertificate} className="text-xs gap-1">
                      <Download className="w-3.5 h-3.5" />
                      Certificate
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-8 min-w-0 space-y-4">
            <NetworkViewer3D
              file={embedResult?.file ?? baselineFile}
              baselineFile={baselineFile}
              touchedIndices={touchedIndices}
              mode={viewerMode}
              onModeChange={setViewerMode}
            />

            {!embedResult && (
              <Card className="border-[#e5e7eb] bg-white">
                <CardContent className="p-5 space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#171717]">Fingerprinting pipeline</h3>
                    <p className="mt-1 text-xs leading-5 text-[#6b7280]">
                      {pipelineState === "running"
                        ? "Running in your browser — every figure below comes from the step that just finished."
                        : pipelineState === "error"
                          ? "The run stopped. The checkpoint was not modified."
                          : "Eight steps run in your browser when you click Fingerprint weights. No weights leave this page."}
                    </p>
                  </div>
                  <PipelineStages
                    stages={FINGERPRINT_STAGES.map((st): PipelineStage => ({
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

            {embedResult && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <MetricCard
                  title="Weights Changed"
                  value={embedResult.stats.changedWeights.toLocaleString()}
                  subtext={`of ${embedResult.stats.weightCount.toLocaleString()} (${embedResult.stats.iterations} iters)`}
                />
                <MetricCard
                  title="Max |Δw|"
                  value={embedResult.stats.maxAbsDelta.toFixed(5)}
                  subtext="Per-weight shift"
                />
                <MetricCard
                  title="Relative L2"
                  value={`${(embedResult.stats.relL2 * 100).toFixed(2)}%`}
                  subtext="||Δw||₂ / ||w||₂"
                />
                <MetricCard
                  title="Test Accuracy"
                  value={
                    evalAfter && evalBefore
                      ? `${(evalAfter.accuracy * 100).toFixed(2)}%`
                      : "N/A"
                  }
                  subtext={
                    evalBefore && evalAfter
                      ? `Before: ${(evalBefore.accuracy * 100).toFixed(2)}%`
                      : "No test set"
                  }
                />
              </div>
            )}

            {isBundledModel && evalBefore && evalAfter && (
              <Card className="border-[#e5e7eb] bg-white">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#171717]">
                    Live Digits Test-Set Confusion Matrices (360 samples)
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <MiniConfusionMatrix
                    matrix={evalBefore.confusionMatrix}
                    title={`Before Fingerprinting (${(evalBefore.accuracy * 100).toFixed(2)}%)`}
                  />
                  <MiniConfusionMatrix
                    matrix={evalAfter.confusionMatrix}
                    title={`After Fingerprinting (${(evalAfter.accuracy * 100).toFixed(2)}%)`}
                  />
                </CardContent>
              </Card>
            )}

            <LayerTable
              file={embedResult?.file ?? baselineFile}
              perTensorDelta={embedResult?.stats.perTensorDelta}
            />
          </div>
        </div>
      )}

      {/* TAB 2: VERIFY */}
      {activeTab === "verify" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-4 min-w-0 border-[#e5e7eb] bg-white">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#f97316]" />
                Suspect Model &amp; Secret
              </CardTitle>
              <CardDescription className="text-xs">
                Re-derives 192 keyed sparse projections to decode and verify the 64-bit MAC.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              <input
                ref={verifyInputRef}
                type="file"
                accept=".safetensors"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleVerifyUpload(f);
                }}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => verifyInputRef.current?.click()}
                  className="text-xs gap-1.5 flex-1"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Suspect
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={loadPythonFingerprintedSample}
                  className="text-xs"
                >
                  Python Sample
                </Button>
              </div>
              {embedResult && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSuspectFile(embedResult.file);
                    setSuspectName("Last fingerprinted model");
                    setVerifyResult(null);
                  }}
                  className="w-full text-xs"
                >
                  Use Last Fingerprinted Model
                </Button>
              )}

              <div className="text-[11px] font-mono text-[#6b7280] bg-[#fafafa] border border-[#e5e7eb] rounded px-2.5 py-1.5">
                Suspect: <span className="text-[#171717]">{suspectName || "None loaded"}</span>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#171717]">Expected Owner (optional)</label>
                <Input value={verifyOwner} onChange={(e) => setVerifyOwner(e.target.value)} className="text-xs h-8" />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#171717]">Secret Key</label>
                <div className="relative">
                  <Input
                    type={showVerifySecret ? "text" : "password"}
                    value={verifySecret}
                    onChange={(e) => setVerifySecret(e.target.value)}
                    className="text-xs h-8 font-mono pr-8"
                  />
                  <button
                    type="button"
                    aria-label={showVerifySecret ? "Hide verify secret key" : "Show verify secret key"}
                    onClick={() => setShowVerifySecret((v) => !v)}
                    className="absolute right-2 top-2 text-[#6b7280]"
                  >
                    {showVerifySecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {verifyError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2">{verifyError}</div>
              )}

              <Button
                onClick={handleRunDecoder}
                disabled={!suspectFile || isVerifying}
                className="w-full bg-[#f97316] hover:bg-[#ea580c] text-white h-9 text-xs gap-1.5"
              >
                {isVerifying ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                {isVerifying ? "Decoding..." : "Run decoder"}
              </Button>
            </CardContent>
          </Card>

          <div className="lg:col-span-8 min-w-0 space-y-4">
            {!verifyResult ? (
              <Card className="border-[#e5e7eb] bg-white">
                <CardContent className="py-10 space-y-3">
                  <div className="rounded-md bg-[#fafafa] border border-[#e5e7eb] px-3 py-2 text-[11px] text-[#6b7280]">
                    Illustration notice: Load a suspect <code className="font-mono">.safetensors</code> file and click{" "}
                    <strong className="text-[#171717]">Run decoder</strong> to compute real projection margins and HMAC verification.
                  </div>
                  <EmptyState
                    title="Decoder has not run yet"
                    description="Upload a suspect checkpoint or load the Python-fingerprinted sample, then click Run decoder."
                  />
                </CardContent>
              </Card>
            ) : (
              <>
                <Card
                  className={`border ${
                    verifyResult.verdict === "VERIFIED"
                      ? "border-emerald-300 bg-emerald-50/40"
                      : verifyResult.verdict === "TAMPERED"
                      ? "border-amber-300 bg-amber-50/40"
                      : "border-[#e5e7eb] bg-white"
                  }`}
                >
                  <CardContent className="pt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {verifyResult.verdict === "VERIFIED" ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      ) : (
                        <ShieldAlert className="w-5 h-5 text-amber-600" />
                      )}
                      <div>
                        <div className="text-sm font-semibold text-[#171717]">Verdict: {verifyResult.verdict}</div>
                        <div className="text-xs font-mono text-[#6b7280]">
                          Owner ID: 0x{verifyResult.ownerId} · MAC: {verifyResult.macValid ? "VALID" : "INVALID"} ·
                          Projection BER: {(verifyResult.ber * 100).toFixed(1)}%
                        </div>
                      </div>
                    </div>
                    <div className="text-xs font-mono text-[#171717]">
                      Mean |margin|: {verifyResult.meanAbsMargin.toFixed(4)}
                    </div>
                  </CardContent>
                </Card>

                <MarginHistogram
                  marginsBefore={cleanBaselineMargins ?? verifyResult.margins}
                  marginsAfter={cleanBaselineMargins ? verifyResult.margins : undefined}
                  afterLabel="Suspect"
                />

                <Card className="border-[#e5e7eb] bg-white">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#171717]">
                        64-Bit Decoded Payload Grid
                      </CardTitle>
                      <span className="text-[11px] font-mono text-[#6b7280]">0x{verifyResult.payloadHex}</span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-8 sm:grid-cols-16 gap-1">
                      {verifyResult.bits.map((b, i) => (
                        <div
                          key={i}
                          title={`Bit ${i}: ${b} (margin=${verifyResult.margins[i]?.toFixed(4)})`}
                          className={`h-6 rounded border text-[10px] font-mono flex items-center justify-center ${
                            b === 1
                              ? "bg-[#f97316] border-[#ea580c] text-white font-semibold"
                              : "bg-[#171717] border-[#171717] text-white"
                          }`}
                        >
                          {b}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ROBUSTNESS LAB */}
      {activeTab === "analysis" && (
        <div className="space-y-6">
          <Card className="border-[#e5e7eb] bg-white">
            <CardContent className="pt-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-[#171717]">Model Weight Attack &amp; Robustness Lab</h2>
                  {labUsedDemo && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-medium">
                      Auto-fingerprinted with demo key (Acme Bio)
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#6b7280]">
                  Evaluates in-browser quantization, pruning, noise, renaming, and overwrite attacks alongside offline Python fine-tuning runs.
                </p>
              </div>
              <Button
                onClick={handleRunAttackLab}
                disabled={isRunningLab}
                className="bg-[#f97316] hover:bg-[#ea580c] text-white h-9 text-xs gap-1.5"
              >
                {isRunningLab ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                {isRunningLab ? "Running Matrix..." : attackRows.length > 0 ? "Re-run Attack Matrix" : "Run Attack Matrix"}
              </Button>
            </CardContent>
          </Card>

          {labError && (
            <div className="rounded-md bg-red-50 border border-red-200 p-3 text-xs text-red-700">{labError}</div>
          )}

          {attackRows.length === 0 ? (
            <Card className="border-[#e5e7eb] bg-white">
              <CardContent className="py-12">
                <EmptyState
                  title="No robustness results yet"
                  description="Click Run Attack Matrix above to evaluate quantization, pruning, noise, and offline fine-tuning."
                />
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ModelAttackSvgChart
                  title="Accuracy vs. Magnitude Pruning"
                  subtitle="Test accuracy (%) as smallest-magnitude weights are zeroed"
                  series={pruneSeries}
                  yUnit="%"
                  yMax={100}
                />
                <ModelAttackSvgChart
                  title="Min Projection Margin vs. Gaussian Noise"
                  subtitle="Minimum signed margin across 64 bits vs. σ × std(W)"
                  series={noiseMarginSeries}
                  yUnit=""
                  yMax={0.25}
                />
              </div>

              <Card className="border-[#e5e7eb] bg-white">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#171717]">
                    Attack Matrix (Click any browser row to inspect TensorHeatmap &amp; MarginHistogram)
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#f9fafb] border-y border-[#e5e7eb] text-[11px] text-[#6b7280]">
                      <tr>
                        <th className="px-3 py-2 font-medium">Attack</th>
                        <th className="px-3 py-2 font-medium">Source</th>
                        <th className="px-3 py-2 font-medium">Accuracy</th>
                        <th className="px-3 py-2 font-medium">Δ Acc</th>
                        <th className="px-3 py-2 font-medium">BER</th>
                        <th className="px-3 py-2 font-medium">Min Margin</th>
                        <th className="px-3 py-2 font-medium">Verdict</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e5e7eb]">
                      {attackRows.map((row, idx) => (
                        <tr
                          key={`${row.attack}-${row.params}`}
                          onClick={() => void handleSelectAttackRow(idx)}
                          className={`cursor-pointer ${
                            selectedAttackIdx === idx ? "bg-[#fff7ed]" : "hover:bg-[#f9fafb]"
                          }`}
                        >
                          <td className="px-3 py-2">
                            <div className="font-mono font-medium text-[#171717]">{row.attack}</div>
                            <div className="text-[11px] font-mono text-[#6b7280]">{row.params}</div>
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                                row.source === "browser"
                                  ? "bg-[#f4f4f5] text-[#171717]"
                                  : "bg-blue-50 text-blue-700 border border-blue-200"
                              }`}
                            >
                              {row.source}
                            </span>
                            {row.note && <div className="text-[10px] text-[#6b7280] mt-0.5">{row.note}</div>}
                          </td>
                          <td className="px-3 py-2 font-mono text-[#171717]">{(row.accuracy * 100).toFixed(2)}%</td>
                          <td className="px-3 py-2 font-mono text-[#6b7280]">
                            {(row.accuracyDelta * 100).toFixed(2)} pp
                          </td>
                          <td className="px-3 py-2 font-mono text-[#171717]">{(row.ber * 100).toFixed(1)}%</td>
                          <td className="px-3 py-2 font-mono text-[#171717]">{row.minMargin.toFixed(4)}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                row.verdict === "VERIFIED"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : row.verdict === "TAMPERED"
                                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                                  : "bg-neutral-100 text-neutral-700 border border-neutral-200"
                              }`}
                            >
                              {row.verdict}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              {selectedAttackRow?.attackedFile && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#e5e7eb] rounded-lg px-4 py-2.5">
                    <div className="text-xs font-semibold text-[#171717]">
                      Inspecting: {selectedAttackRow.attack} ({selectedAttackRow.params})
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        setSuspectFile(selectedAttackRow.attackedFile!);
                        setSuspectName(`Attacked [${selectedAttackRow.attack}: ${selectedAttackRow.params}]`);
                        setVerifySecret(labUsedDemo ? "helixsign-model-demo-key" : secret);
                        setVerifyOwner(labUsedDemo ? "Acme Bio" : owner);
                        setVerifyResult(null);
                        switchTab("verify");
                      }}
                      className="bg-[#f97316] hover:bg-[#ea580c] text-white h-8 text-xs gap-1.5"
                    >
                      Send to Verify
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </div>

                  <TensorHeatmap
                    original={labFingerprinted ?? labBaseline}
                    fingerprinted={selectedAttackRow.attackedFile}
                  />
                  {labCleanMargins && selectedAttackMargins && (
                    <MarginHistogram
                      marginsBefore={labCleanMargins}
                      marginsAfter={selectedAttackMargins}
                      afterLabel={selectedAttackRow.attack}
                    />
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 4: ARCHITECTURE */}
      {activeTab === "architecture" && (
        <div className="space-y-6">
          <Card className="border-[#e5e7eb] bg-white">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#f97316]" />
                Spread-Spectrum Weight Fingerprinting Pipeline
              </CardTitle>
              <CardDescription className="text-xs">
                Bit-exact Python (NumPy) and TypeScript (WebCrypto) implementation for .safetensors checkpoints.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {[
                  { step: "1. Secret", sub: "User passphrase", accent: false },
                  { step: "2. HKDF-SHA256", sub: "projKey + macKey", accent: true },
                  { step: "3. Keyed Projections", sub: "192 sparse ±1/√k vectors", accent: false },
                  { step: "4. Min-L2 Margin", sub: "w += (b·m - X·w) X", accent: true },
                  { step: "5. Safetensors", sub: "F32 / F16 / BF16 checkpoint", accent: false },
                ].map((n, i) => (
                  <div
                    key={n.step}
                    style={{ animationDelay: `${i * 180}ms` }}
                    className={`rounded-lg border p-3 ${
                      n.accent ? "border-[#f97316]/60 bg-[#fff7ed] animate-pulse" : "border-[#e5e7eb] bg-[#fafafa]"
                    }`}
                  >
                    <div className="text-xs font-semibold text-[#171717]">{n.step}</div>
                    <div className="text-[11px] font-mono text-[#6b7280] mt-1">{n.sub}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="border-[#e5e7eb] bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2 text-amber-700">
                <AlertTriangle className="w-4 h-4" />
                Honest Threat Model &amp; Limits
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#6b7280] space-y-1.5 leading-relaxed">
              <p>• <strong className="text-[#171717]">White-box requirement:</strong> verification requires access to the suspect <code className="font-mono">.safetensors</code> weights; black-box API-only probing is not implemented.</p>
              <p>• <strong className="text-[#171717]">Heavy fine-tuning or knowledge distillation:</strong> retraining all layers with large updates or distilling a fresh student architecture from outputs can erase weight-space projections.</p>
              <p>• <strong className="text-[#171717]">Format scope:</strong> <code className="font-mono">.safetensors</code> (F32/F16/BF16) is implemented; ONNX support is planned, not built.</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 5: SETTINGS */}
      {activeTab === "settings" && (
        <Card className="border-[#e5e7eb] bg-white max-w-xl">
          <CardHeader className="pb-3 border-b border-[#e5e7eb]">
            <CardTitle className="text-sm flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#f97316]" />
              Fingerprint Embedding Defaults
            </CardTitle>
            <CardDescription className="text-xs">
              Persisted in browser storage for Embed and Robustness Lab runs.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-[#171717]">Target Projection Margin (m)</span>
                <span className="font-mono text-[#f97316] font-semibold">{margin.toFixed(3)}</span>
              </div>
              <input
                type="range"
                min={0.02}
                max={0.15}
                step={0.01}
                value={margin}
                onChange={(e) => setMargin(Number(e.target.value))}
                className="w-full accent-[#f97316]"
              />
              <p className="text-[11px] text-[#6b7280]">
                Higher margin improves pruning/noise survival at the cost of larger weight L2 shift. Default 0.060 keeps accuracy drop &lt; 0.5 pp.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#f3f4f6]">
              <div>
                <div className="text-[#6b7280]">Payload Redundancy</div>
                <div className="font-mono text-[#171717] mt-0.5">R = 3 (192 projections)</div>
              </div>
              <div>
                <div className="text-[#6b7280]">Eligible Tensors</div>
                <div className="font-mono text-[#171717] mt-0.5">2-D weights (1-D biases skipped)</div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function ModelFingerprintPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#6b7280]">Loading studio...</div>}>
      <ModelFingerprintContent />
    </Suspense>
  );
}
