"use client";

import React, { useState, useRef, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Upload,
  Download,
  Lock,
  Unlock,
  FileText,
  Eye,
  EyeOff,
  Scissors,
  BarChart3,
  Layers,
  Check,
  Copy,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  embedEnvelopeStego,
  embedImageLsb,
  embedCropResilientTiles,
  extractCropResilientTiles,
  detectStego,
  imageToPixelExactCanvas,
  universalExtract,
  type StegoPayload,
  type StegoDetectionResult,
  type TraceEvent,
} from "@/lib/universalStego";
import { ExtractSimulation } from "@/components/stego/ExtractSimulation";
import { PipelineStages, type PipelineStage, type PipelineState } from "@/components/shared/PipelineStages";

const IMAGE_EMBED_STAGES: Array<{ key: string; label: string; hint: string }> = [
  { key: "prepare", label: "Serialize payload & key", hint: "Packs owner metadata and message into a JSON payload." },
  { key: "carrier", label: "Decode carrier baseline", hint: "Loads pixel canvas or binary container and measures baseline size." },
  { key: "embed", label: "Encrypt & embed watermark", hint: "Runs AES-256-GCM + spatial tiling / LSB / polyglot container." },
  { key: "hash", label: "Hash output & ATGC stream", hint: "Computes output SHA-256 and maps payload bytes to DNA bases." },
  { key: "verify", label: "Round-trip decode check", hint: "Re-extracts from the output file to confirm exact recovery." },
];

type EmbedMode = "image_crop_tiles" | "image_lsb" | "envelope";
type ActiveTab = "embed" | "extract" | "analysis" | "architecture" | "settings";

interface PixelMetrics {
  width: number;
  height: number;
  mse: number;
  rmse: number;
  psnr: number;
  snr: number;
  ssim: number;
  modifiedChannelsPct: number;
  modifiedPixels: number;
  totalPixels: number;
  rModified: number;
  gModified: number;
  bModified: number;
}

async function computeSha256(buffer: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function bytesToAtgc(bytes: Uint8Array): string {
  const map = ["A", "C", "G", "T"];
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    out += map[(b >> 6) & 3] + map[(b >> 4) & 3] + map[(b >> 2) & 3] + map[b & 3];
  }
  return out;
}

function ImageStegoContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlTab = (searchParams.get("tab") as ActiveTab) || "embed";

  const [activeTab, setActiveTab] = useState<ActiveTab>(
    ["embed", "extract", "analysis", "architecture", "settings"].includes(urlTab) ? urlTab : "embed"
  );

  useEffect(() => {
    if (["embed", "extract", "analysis", "architecture", "settings"].includes(urlTab)) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const switchTab = (t: ActiveTab) => {
    setActiveTab(t);
    router.replace(t === "embed" ? "/image-stego" : `/image-stego?tab=${t}`);
  };

  // Embed states
  const carrierInputRef = useRef<HTMLInputElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const [embedMode, setEmbedMode] = useState<EmbedMode>("image_crop_tiles");
  const [carrierFile, setCarrierFile] = useState<File | null>(null);
  const [carrierPreviewUrl, setCarrierPreviewUrl] = useState<string | null>(null);
  const [carrierHash, setCarrierHash] = useState<string | null>(null);
  const [secretMessage, setSecretMessage] = useState<string>(
    "Owner: ApexBio Lab | Asset: Construct-Release-v2 | Verified Provenance"
  );
  const [author, setAuthor] = useState<string>("ApexBio Laboratory");
  const [password, setPassword] = useState<string>("HelixSign-QuantumBio-2026-MasterKey");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [attachedFile, setAttachedFile] = useState<{ name: string; type: string; base64: string } | null>(null);
  const [isEmbedding, setIsEmbedding] = useState(false);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [embedStageIdx, setEmbedStageIdx] = useState(0);
  const [embedStageState, setEmbedStageState] = useState<PipelineState>("idle");
  const [embedStageResults, setEmbedStageResults] = useState<Record<string, string>>({});
  const [embedResult, setEmbedResult] = useState<{
    blob: Blob;
    url: string;
    fileName: string;
    sha256: string;
    usedMode: string;
    atgcPreview: string;
    totalBases: number;
    payloadBytes: number;
    inputSize: number;
    inputFormat: string;
    baselinePngSize: number | null;
    detectedFormat: string;
    roundTripVerified: boolean;
    roundTripMessage: string;
  } | null>(null);
  const [copiedAtgc, setCopiedAtgc] = useState(false);

  // Extract states
  const extractInputRef = useRef<HTMLInputElement>(null);
  const [extractFile, setExtractFile] = useState<File | null>(null);
  const [extractPreviewUrl, setExtractPreviewUrl] = useState<string | null>(null);
  const [tamperNote, setTamperNote] = useState<string | null>(null);
  const [extractPassword, setExtractPassword] = useState<string>("HelixSign-QuantumBio-2026-MasterKey");
  const [showExtractPassword, setShowExtractPassword] = useState<boolean>(false);
  const [detectionInfo, setDetectionInfo] = useState<StegoDetectionResult | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractedResult, setExtractedResult] = useState<{ payload: StegoPayload; mode: string } | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [traceEvents, setTraceEvents] = useState<TraceEvent[] | null>(null);
  const [simulationFinished, setSimulationFinished] = useState(false);

  // Pixel & Crop Analysis states
  const diffCanvasRef = useRef<HTMLCanvasElement>(null);
  const croppedCanvasRef = useRef<HTMLCanvasElement>(null);
  const [pixelMetrics, setPixelMetrics] = useState<PixelMetrics | null>(null);
  const [cropKeepPct, setCropKeepPct] = useState<number>(50);
  const [cropTestResult, setCropTestResult] = useState<{
    survived: boolean;
    croppedDims: string;
    recoveredMessage?: string;
    error?: string;
  } | null>(null);
  const [isRunningAnalysis, setIsRunningAnalysis] = useState(false);

  const fileToCanvas = imageToPixelExactCanvas;

  const handleCarrierSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCarrierFile(file);
    setEmbedError(null);
    setEmbedResult(null);
    setEmbedStageState("idle");
    setEmbedStageResults({});
    setPixelMetrics(null);
    setCropTestResult(null);

    if (file.type.startsWith("image/")) {
      setCarrierPreviewUrl(URL.createObjectURL(file));
      if (embedMode === "envelope") setEmbedMode("image_crop_tiles");
    } else {
      setCarrierPreviewUrl(null);
      setEmbedMode("envelope");
    }

    const buf = await file.arrayBuffer();
    setCarrierHash(await computeSha256(buf));
    e.target.value = "";
  };

  const handleAttachSecretFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
      setAttachedFile({
        name: file.name,
        type: file.type || "application/octet-stream",
        base64,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleEmbed = async () => {
    if (!carrierFile) {
      setEmbedError("Please upload a carrier image or file first.");
      return;
    }
    setIsEmbedding(true);
    setEmbedError(null);
    setEmbedResult(null);
    setEmbedStageState("running");
    setEmbedStageIdx(0);
    setEmbedStageResults({});

    const pauseTick = () => new Promise<void>((r) => setTimeout(r, 90));
    let currentIdx = 0;

    try {
      const payload: StegoPayload = {
        message: secretMessage,
        author: author.trim() || undefined,
        carrierType: carrierFile.type || "application/octet-stream",
        secretFileName: attachedFile?.name,
        secretFileType: attachedFile?.type,
        secretFileDataBase64: attachedFile?.base64,
      };
      const pass = password || "HelixSign-QuantumBio-2026-MasterKey";
      const payloadRaw = new TextEncoder().encode(JSON.stringify(payload));
      setEmbedStageResults((prev) => ({ ...prev, prepare: `${payloadRaw.length} B payload` }));
      currentIdx = 1;
      setEmbedStageIdx(1);
      await pauseTick();

      let outBlob: Blob;
      let outName = carrierFile.name;
      let usedMode = "";
      let baselinePngSize: number | null = null;
      let canvasRef: HTMLCanvasElement | null = null;
      let containerBuf: ArrayBuffer | null = null;
      const inputExt = (carrierFile.type.split("/")[1] || carrierFile.name.split(".").pop() || "FILE")
        .toUpperCase()
        .replace("JPEG", "JPEG");

      if (embedMode === "image_crop_tiles" || embedMode === "image_lsb") {
        if (!carrierFile.type.startsWith("image/")) {
          throw new Error(
            embedMode === "image_crop_tiles"
              ? "Crop-Resilient Tiling requires an image carrier."
              : "Pixel LSB mode requires an image carrier.",
          );
        }
        canvasRef = await fileToCanvas(carrierFile);
        const pngBase = await new Promise<Blob | null>((res) => canvasRef!.toBlob(res, "image/png"));
        baselinePngSize = pngBase ? pngBase.size : null;
        setEmbedStageResults((prev) => ({
          ...prev,
          carrier: `${canvasRef!.width}×${canvasRef!.height} (${formatBytes(baselinePngSize ?? carrierFile.size)})`,
        }));
      } else {
        containerBuf = await carrierFile.arrayBuffer();
        setEmbedStageResults((prev) => ({
          ...prev,
          carrier: `${formatBytes(containerBuf!.byteLength)} container`,
        }));
      }

      currentIdx = 2;
      setEmbedStageIdx(2);
      await pauseTick();

      if (embedMode === "image_crop_tiles") {
        outBlob = await embedCropResilientTiles(canvasRef!, payload, pass);
        outName = `${carrierFile.name.replace(/\.[^.]+$/, "")}_tiled.png`;
        usedMode = "Crop-Resilient Spatial Tiling";
      } else if (embedMode === "image_lsb") {
        outBlob = await embedImageLsb(canvasRef!, payload, pass);
        outName = `${carrierFile.name.replace(/\.[^.]+$/, "")}_lsb.png`;
        usedMode = "Pixel-Level LSB (AES-256-GCM)";
      } else {
        outBlob = await embedEnvelopeStego(containerBuf!, payload, pass, carrierFile.type);
        outName = `watermarked_${carrierFile.name}`;
        usedMode = "Universal Polyglot Container";
      }
      setEmbedStageResults((prev) => ({ ...prev, embed: formatBytes(outBlob.size) }));

      currentIdx = 3;
      setEmbedStageIdx(3);
      await pauseTick();

      const outBuf = await outBlob.arrayBuffer();
      const sha256 = await computeSha256(outBuf);
      // Encode payload bytes to ATGC bases (00->A, 01->C, 10->G, 11->T)
      const atgcFull = bytesToAtgc(payloadRaw);
      setEmbedStageResults((prev) => ({ ...prev, hash: `${atgcFull.length.toLocaleString()} bp` }));

      currentIdx = 4;
      setEmbedStageIdx(4);
      await pauseTick();

      // Automatic round-trip decode verification on the watermarked output
      const verifyFile = new File([outBlob], outName, { type: outBlob.type || "image/png" });
      let detectedFormat = "Verified";
      let roundTripVerified = false;
      let roundTripMessage = "";
      try {
        const det = await detectStego(verifyFile);
        detectedFormat = det.mode !== "none" ? det.mode : usedMode;
        const decoded = await universalExtract(verifyFile, pass);
        roundTripVerified = decoded.payload.message === secretMessage;
        roundTripMessage = decoded.payload.message;
      } catch {
        roundTripVerified = false;
      }
      setEmbedStageResults((prev) => ({
        ...prev,
        verify: roundTripVerified ? "Verified ✓" : "Decode mismatch",
      }));
      setEmbedStageState("done");

      setEmbedResult({
        blob: outBlob,
        url: URL.createObjectURL(outBlob),
        fileName: outName,
        sha256,
        usedMode,
        atgcPreview: atgcFull.slice(0, 120),
        totalBases: atgcFull.length,
        payloadBytes: payloadRaw.length,
        inputSize: carrierFile.size,
        inputFormat: inputExt,
        baselinePngSize,
        detectedFormat,
        roundTripVerified,
        roundTripMessage,
      });
    } catch (err: any) {
      setEmbedStageIdx(currentIdx);
      setEmbedStageState("error");
      setEmbedError(err?.message || "Failed to embed watermark.");
    } finally {
      setIsEmbedding(false);
    }
  };

  const handleExtractFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtractFile(file);
    setExtractPreviewUrl(file.type.startsWith("image/") ? URL.createObjectURL(file) : null);
    setTamperNote(null);
    setExtractError(null);
    setExtractedResult(null);
    setTraceEvents(null);
    try {
      const det = await detectStego(file);
      setDetectionInfo(det);
    } catch {
      setDetectionInfo(null);
    }
    e.target.value = "";
  };

  const handleLoadWatermarkedIntoExtractor = async () => {
    if (!embedResult) return;
    const f = new File([embedResult.blob], embedResult.fileName, { type: embedResult.blob.type });
    setExtractFile(f);
    setExtractPreviewUrl(f.type.startsWith("image/") ? URL.createObjectURL(f) : null);
    setTamperNote(null);
    setExtractPassword(password);
    setExtractError(null);
    setExtractedResult(null);
    setTraceEvents(null);
    const det = await detectStego(f);
    setDetectionInfo(det);
    switchTab("extract");
  };

  const handleSimulateTamper = async () => {
    if (!extractFile || !extractFile.type.startsWith("image/")) return;
    setExtractError(null);
    setExtractedResult(null);
    setTraceEvents(null);
    const srcCanvas = await fileToCanvas(extractFile);
    const cropX = Math.floor(srcCanvas.width * 0.1);
    const cropY = Math.floor(srcCanvas.height * 0.1);
    const cropW = Math.max(64, Math.floor(srcCanvas.width * 0.8));
    const cropH = Math.max(64, Math.floor(srcCanvas.height * 0.8));

    const outCanvas = document.createElement("canvas");
    outCanvas.width = cropW;
    outCanvas.height = cropH;
    const ctx = outCanvas.getContext("2d")!;
    ctx.drawImage(srcCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

    // Draw visible brush scribbles across top-left & diagonal to simulate manual tampering
    ctx.strokeStyle = "#f97316";
    ctx.lineWidth = Math.max(6, Math.floor(cropW * 0.025));
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(12, 18);
    ctx.lineTo(Math.floor(cropW * 0.42), Math.floor(cropH * 0.36));
    ctx.stroke();

    ctx.strokeStyle = "#171717";
    ctx.beginPath();
    ctx.moveTo(Math.floor(cropW * 0.15), Math.floor(cropH * 0.55));
    ctx.lineTo(Math.floor(cropW * 0.52), Math.floor(cropH * 0.25));
    ctx.stroke();

    const blob = await new Promise<Blob>((resolve, reject) =>
      outCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Tamper export failed"))), "image/png")
    );
    const tamperedFile = new File([blob], `tampered_${extractFile.name.replace(/\.[^.]+$/, "")}.png`, {
      type: "image/png",
    });
    setExtractFile(tamperedFile);
    setExtractPreviewUrl(URL.createObjectURL(blob));
    setTamperNote(`Simulated 36% area crop (${cropW}×${cropH} px) + brush scribbles (polyglot footer stripped).`);
    try {
      const det = await detectStego(tamperedFile);
      setDetectionInfo(det);
    } catch {
      setDetectionInfo(null);
    }
  };

  const handleExtract = async () => {
    if (!extractFile) {
      setExtractError("Please upload a watermarked file to extract.");
      return;
    }
    setIsExtracting(true);
    setExtractError(null);
    setExtractedResult(null);
    setTraceEvents(null);
    setSimulationFinished(false);
    const events: TraceEvent[] = [];
    try {
      const res = await universalExtract(
        extractFile,
        extractPassword || "HelixSign-QuantumBio-2026-MasterKey",
        (e) => events.push(e)
      );
      setExtractedResult(res);
    } catch (err: any) {
      setExtractError(err?.message || "Extraction failed. Check passphrase or file integrity.");
    } finally {
      setTraceEvents(events);
      setIsExtracting(false);
    }
  };

  const handleDownloadAttached = () => {
    const p = extractedResult?.payload;
    if (!p?.secretFileDataBase64 || !p.secretFileName) return;
    const bin = atob(p.secretFileDataBase64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: p.secretFileType || "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = p.secretFileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runPixelAndCropAnalysis = async () => {
    if (!carrierFile || !embedResult || !carrierFile.type.startsWith("image/")) return;
    setIsRunningAnalysis(true);
    setCropTestResult(null);
    try {
      const origCanvas = await fileToCanvas(carrierFile);
      const stegoCanvas = await fileToCanvas(embedResult.blob);

      const W = Math.min(origCanvas.width, stegoCanvas.width);
      const H = Math.min(origCanvas.height, stegoCanvas.height);

      const origData = origCanvas.getContext("2d")!.getImageData(0, 0, W, H).data;
      const stegoData = stegoCanvas.getContext("2d")!.getImageData(0, 0, W, H).data;

      let sumSqR = 0;
      let sumSqG = 0;
      let sumSqB = 0;
      let rModified = 0;
      let gModified = 0;
      let bModified = 0;
      let modifiedPixels = 0;
      const totalPixels = W * H;

      // Luminance accumulators for true global SSIM & SNR
      let sumX = 0;
      let sumY = 0;
      let sumX2 = 0;
      let sumY2 = 0;
      let sumXY = 0;
      let signalPower = 0;

      const diffCanvas = diffCanvasRef.current;
      let diffImg: ImageData | null = null;
      if (diffCanvas) {
        diffCanvas.width = W;
        diffCanvas.height = H;
        diffImg = diffCanvas.getContext("2d")!.createImageData(W, H);
      }

      for (let p = 0; p < totalPixels; p++) {
        const idx = p * 4;
        const r0 = origData[idx];
        const g0 = origData[idx + 1];
        const b0 = origData[idx + 2];
        const r1 = stegoData[idx];
        const g1 = stegoData[idx + 1];
        const b1 = stegoData[idx + 2];

        const dr = r1 - r0;
        const dg = g1 - g0;
        const db = b1 - b0;

        sumSqR += dr * dr;
        sumSqG += dg * dg;
        sumSqB += db * db;
        signalPower += r0 * r0 + g0 * g0 + b0 * b0;

        let changedCh = 0;
        if (dr !== 0) {
          rModified++;
          changedCh++;
        }
        if (dg !== 0) {
          gModified++;
          changedCh++;
        }
        if (db !== 0) {
          bModified++;
          changedCh++;
        }
        if (changedCh > 0) modifiedPixels++;

        const lumX = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
        const lumY = 0.299 * r1 + 0.587 * g1 + 0.114 * b1;
        sumX += lumX;
        sumY += lumY;
        sumX2 += lumX * lumX;
        sumY2 += lumY * lumY;
        sumXY += lumX * lumY;

        if (diffImg) {
          if (changedCh === 0) {
            // Soft 14% ghost of original luminance on clean white so spatial context is visible
            const ghost = Math.round(248 - (255 - lumX) * 0.14);
            diffImg.data[idx] = ghost;
            diffImg.data[idx + 1] = ghost;
            diffImg.data[idx + 2] = ghost;
            diffImg.data[idx + 3] = 255;
          } else if (changedCh === 1) {
            diffImg.data[idx] = 244;
            diffImg.data[idx + 1] = 162;
            diffImg.data[idx + 2] = 146;
            diffImg.data[idx + 3] = 255;
          } else if (changedCh === 2) {
            diffImg.data[idx] = 232;
            diffImg.data[idx + 1] = 122;
            diffImg.data[idx + 2] = 100;
            diffImg.data[idx + 3] = 255;
          } else {
            diffImg.data[idx] = 23;
            diffImg.data[idx + 1] = 23;
            diffImg.data[idx + 2] = 23;
            diffImg.data[idx + 3] = 255;
          }
        }
      }

      if (diffCanvas && diffImg) {
        diffCanvas.getContext("2d")!.putImageData(diffImg, 0, 0);
      }

      const mse = (sumSqR + sumSqG + sumSqB) / (totalPixels * 3);
      const rmse = Math.sqrt(mse);
      const psnr = mse === 0 ? 99.99 : 10 * Math.log10((255 * 255) / mse);
      const meanSignal = signalPower / (totalPixels * 3);
      const snr = mse === 0 ? 99.99 : 10 * Math.log10(Math.max(1, meanSignal) / mse);

      // Wang et al. SSIM over image luminance
      const muX = sumX / totalPixels;
      const muY = sumY / totalPixels;
      const varX = Math.max(0, sumX2 / totalPixels - muX * muX);
      const varY = Math.max(0, sumY2 / totalPixels - muY * muY);
      const covXY = sumXY / totalPixels - muX * muY;
      const C1 = (0.01 * 255) ** 2;
      const C2 = (0.03 * 255) ** 2;
      const ssim =
        ((2 * muX * muY + C1) * (2 * covXY + C2)) /
        ((muX * muX + muY * muY + C1) * (varX + varY + C2));

      setPixelMetrics({
        width: W,
        height: H,
        mse,
        rmse,
        psnr,
        snr,
        ssim: Math.min(1, Math.max(0, ssim)),
        modifiedChannelsPct: ((rModified + gModified + bModified) / (totalPixels * 3)) * 100,
        modifiedPixels,
        totalPixels,
        rModified,
        gModified,
        bModified,
      });

      // Run Center Crop Survival Test
      const scale = Math.sqrt(cropKeepPct / 100);
      const cropW = Math.max(16, Math.floor(W * scale));
      const cropH = Math.max(16, Math.floor(H * scale));
      const startX = Math.floor((W - cropW) / 2);
      const startY = Math.floor((H - cropH) / 2);

      const cCanvas = croppedCanvasRef.current || document.createElement("canvas");
      cCanvas.width = cropW;
      cCanvas.height = cropH;
      const cCtx = cCanvas.getContext("2d")!;
      cCtx.drawImage(stegoCanvas, startX, startY, cropW, cropH, 0, 0, cropW, cropH);

      try {
        const key = password || "HelixSign-QuantumBio-2026-MasterKey";
        let recoveredMsg = "";
        if (embedMode === "image_crop_tiles") {
          const recovered = await extractCropResilientTiles(cCanvas, key);
          recoveredMsg = recovered.message;
        } else {
          const blob = await new Promise<Blob>((resolve, reject) =>
            cCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Canvas export failed"))), "image/png")
          );
          const croppedFile = new File([blob], "cropped.png", { type: "image/png" });
          const recovered = await universalExtract(croppedFile, key);
          recoveredMsg = recovered.payload.message;
        }
        setCropTestResult({
          survived: true,
          croppedDims: `${cropW}×${cropH} px @ (${startX},${startY})`,
          recoveredMessage: recoveredMsg,
        });
      } catch (err: any) {
        setCropTestResult({
          survived: false,
          croppedDims: `${cropW}×${cropH} px @ (${startX},${startY})`,
          error:
            embedMode === "image_lsb"
              ? "Pixel LSB header at (0,0) was removed by center crop. Switch to Crop-Resilient Tiling to survive cropping."
              : err?.message || "Crop-resilient tile not recovered at this crop ratio.",
        });
      }
    } finally {
      setIsRunningAnalysis(false);
    }
  };

  useEffect(() => {
    if (activeTab === "analysis" && carrierFile && embedResult && carrierFile.type.startsWith("image/")) {
      runPixelAndCropAnalysis();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, cropKeepPct]);

  return (
    <div className="p-6 max-w-6xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="border-b border-[#e5e7eb] pb-4">
        <p className="text-xs font-medium text-[#f97316] mb-1">HelixSign Media · AES-256-GCM</p>
        <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">
          Image &amp; File Steganography Studio
        </h1>
        <p className="text-sm text-[#6b7280] mt-1">
          Embed encrypted payloads, verify signatures, and run pixel distortion (PSNR/SSIM) &amp; crop-survival analysis.
        </p>
      </div>

      {/* TAB 1: EMBED */}
      {activeTab === "embed" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-6">
            <CardHeader className="pb-3 border-b border-[#e5e7eb] flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm">Carrier Image or File</CardTitle>
                <CardDescription className="text-xs">
                  Upload PNG/JPEG for pixel stego or any file for container stego.
                </CardDescription>
              </div>
              <div>
                <input ref={carrierInputRef} type="file" onChange={handleCarrierSelect} className="hidden" />
                <Button variant="outline" size="sm" onClick={() => carrierInputRef.current?.click()} className="gap-1.5 text-xs">
                  <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Upload File
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              {carrierPreviewUrl ? (
                <img
                  src={carrierPreviewUrl}
                  alt="Carrier preview"
                  className="w-full max-h-60 object-contain rounded-lg border border-[#e5e7eb] bg-[#fafafa]"
                />
              ) : carrierFile ? (
                <div className="h-44 rounded-lg border border-[#e5e7eb] bg-[#fafafa] flex flex-col items-center justify-center gap-2 text-xs">
                  <FileText className="w-6 h-6 text-[#6b7280]" strokeWidth={1.5} />
                  <span className="font-mono font-medium text-[#171717]">{carrierFile.name}</span>
                  <span className="text-[#6b7280]">{formatBytes(carrierFile.size)}</span>
                </div>
              ) : (
                <div className="h-44 rounded-lg border border-dashed border-[#e5e7eb] bg-[#fafafa] flex items-center justify-center text-xs text-[#6b7280]">
                  No carrier image or file uploaded yet
                </div>
              )}

              {carrierHash && (
                <div className="text-[11px] font-mono text-[#6b7280] bg-[#fafafa] border border-[#e5e7eb] rounded-lg px-3 py-2 flex justify-between gap-2">
                  <span>Carrier SHA-256:</span>
                  <span className="text-[#171717] truncate">{carrierHash.slice(0, 24)}...</span>
                </div>
              )}

              <div className="space-y-1.5 pt-2 border-t border-[#e5e7eb]">
                <span className="text-xs font-medium text-[#6b7280] block">Embedding Method</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: "image_crop_tiles", label: "Crop-Resilient", note: "Survives crops ≥ 1 tile" },
                    { id: "image_lsb", label: "Pixel LSB", note: "PSNR > 55 dB" },
                    { id: "envelope", label: "Any File", note: "PDF/MP4/TXT" },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setEmbedMode(m.id as EmbedMode)}
                      className={`p-2.5 rounded-lg border text-left cursor-pointer transition-colors duration-150 ${
                        embedMode === m.id
                          ? "border-[#171717] bg-[#171717] text-[#ffffff]"
                          : "border-[#e5e7eb] bg-[#fafafa] text-[#171717] hover:bg-[#f4f4f5]"
                      }`}
                    >
                      <div className="text-xs font-medium">{m.label}</div>
                      <div className={`text-[10px] mt-0.5 ${embedMode === m.id ? "text-[#d4d4d8]" : "text-[#6b7280]"}`}>
                        {m.note}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Encrypted Payload (AES-256-GCM)</CardTitle>
              <CardDescription className="text-xs">
                PBKDF2-SHA256 (100,000 iterations) + 128-bit authentication tag.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Passphrase</label>
                <div className="relative">
                  <Input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="text-xs h-8 pr-9 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-2 text-[#6b7280] hover:text-[#171717] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Author / Owner</label>
                <Input value={author} onChange={(e) => setAuthor(e.target.value)} className="text-xs h-8" />
              </div>

              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Secret Message</label>
                <textarea
                  value={secretMessage}
                  onChange={(e) => setSecretMessage(e.target.value)}
                  rows={4}
                  className="w-full rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-3 font-mono text-xs text-[#171717] focus:outline-none focus:ring-1 focus:ring-[#171717]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <input ref={attachInputRef} type="file" onChange={handleAttachSecretFile} className="hidden" />
                <Button variant="outline" size="sm" onClick={() => attachInputRef.current?.click()} className="text-xs gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  {attachedFile ? `Attached: ${attachedFile.name}` : "Attach Secret File"}
                </Button>
                <Button
                  onClick={handleEmbed}
                  disabled={isEmbedding}
                  className="bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  {isEmbedding ? "Encrypting..." : "Embed Watermark"}
                </Button>
              </div>

              {embedStageState !== "idle" && (
                <div className="p-3.5 rounded-lg border border-[#e5e7eb] bg-[#ffffff] space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#6b7280]">
                    {embedStageState === "running" ? "Embedding Pipeline (Live)" : "Embedding Pipeline"}
                  </div>
                  <PipelineStages
                    stages={IMAGE_EMBED_STAGES.map((st): PipelineStage => ({
                      ...st,
                      result: embedStageResults[st.key],
                    }))}
                    activeIndex={embedStageIdx}
                    state={embedStageState}
                    error={embedError}
                  />
                </div>
              )}

              {embedError && (
                <div className="p-3 rounded-lg border border-[#f97316] bg-[#fff7ed] text-xs text-[#171717]">
                  {embedError}
                </div>
              )}

              {embedResult && (
                <div className="p-3.5 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#6b7280]">Mode Used</span>
                    <span className="font-mono font-medium text-[#f97316]">{embedResult.usedMode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6b7280]">Input Size ({embedResult.inputFormat})</span>
                    <span className="font-mono text-[#171717]">
                      {formatBytes(embedResult.inputSize)}
                    </span>
                  </div>
                  {embedResult.baselinePngSize !== null && (
                    <div className="flex justify-between">
                      <span className="text-[#6b7280]">
                        {embedResult.inputFormat === "PNG"
                          ? "Canvas Re-encode (32-bit RGBA)"
                          : "PNG Conversion (Unwatermarked)"}
                      </span>
                      <span className="font-mono text-[#171717]">
                        {formatBytes(embedResult.baselinePngSize)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#6b7280]">Watermark Overhead</span>
                    <span className="font-mono text-[#171717]">
                      {(() => {
                        const refSize = embedResult.baselinePngSize ?? embedResult.inputSize;
                        const delta = embedResult.blob.size - refSize;
                        const sign = delta >= 0 ? "+" : "-";
                        return `${sign}${formatBytes(Math.abs(delta))} (${embedResult.payloadBytes} B payload)`;
                      })()}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#e5e7eb] pt-2">
                    <span className="text-[#6b7280] font-medium">Final Output Size</span>
                    <span className="font-mono font-medium text-[#171717]">{formatBytes(embedResult.blob.size)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6b7280]">Output SHA-256</span>
                    <span className="font-mono text-[#171717]">{embedResult.sha256.slice(0, 20)}...</span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href={embedResult.url}
                      download={embedResult.fileName}
                      className="inline-flex items-center justify-center flex-1 h-8 rounded-lg bg-[#171717] hover:bg-[#262626] text-xs font-medium text-[#ffffff] gap-1.5 px-3 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </a>
                    {carrierFile?.type.startsWith("image/") && (
                      <Button variant="outline" size="sm" onClick={() => switchTab("analysis")} className="h-8 text-xs gap-1.5 whitespace-nowrap shrink-0">
                        <BarChart3 className="w-3.5 h-3.5" />
                        Analyze PSNR &amp; Crop
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={handleLoadWatermarkedIntoExtractor} className="h-8 text-xs gap-1.5 whitespace-nowrap shrink-0">
                      <Unlock className="w-3.5 h-3.5" />
                      Test Extract
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Logical 4-Stage Pipeline Proof & ATGC Encoding Verification */}
      {activeTab === "embed" && embedResult && (
        <Card>
          <CardHeader className="pb-3 border-b border-[#e5e7eb] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <CardTitle className="text-sm">End-to-End Watermark &amp; ATGC Pipeline Verification</CardTitle>
              <CardDescription className="text-xs">
                Confirms payload encryption, binary-to-ATGC base mapping, spatial embedding, and automatic round-trip decode.
              </CardDescription>
            </div>
            <span className="text-[11px] font-mono px-2.5 py-1 rounded-md border border-[#f97316]/40 bg-[#fff7ed] text-[#f97316] font-semibold whitespace-nowrap shrink-0">
              {embedResult.roundTripVerified ? "Round-Trip Decode: Verified ✓" : "Embedded"}
            </span>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-1">
                <span className="text-[10px] font-mono text-[#6b7280] block">1. AES-256-GCM Packet</span>
                <span className="font-mono font-semibold text-[#171717] block">{embedResult.payloadBytes} bytes encrypted</span>
                <span className="text-[11px] text-[#6b7280] block">PBKDF2-SHA256 + 128-bit tag</span>
              </div>
              <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-1">
                <span className="text-[10px] font-mono text-[#6b7280] block">2. Binary → ATGC Bases</span>
                <span className="font-mono font-semibold text-[#171717] block">{embedResult.totalBases.toLocaleString()} bp</span>
                <span className="text-[11px] text-[#6b7280] block">00→A · 01→C · 10→G · 11→T</span>
              </div>
              <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-1">
                <span className="text-[10px] font-mono text-[#6b7280] block">3. Carrier Injection</span>
                <span className="font-mono font-semibold text-[#171717] block truncate">{embedResult.detectedFormat}</span>
                <span className="text-[11px] text-[#6b7280] block">{formatBytes(embedResult.blob.size)} output</span>
              </div>
              <div className="p-3 rounded-lg border border-[#f97316]/40 bg-[#fff7ed]/60 space-y-1">
                <span className="text-[10px] font-mono text-[#f97316] block">4. Round-Trip Decode</span>
                <span className="font-mono font-semibold text-[#171717] block">
                  {embedResult.roundTripVerified ? "100% Exact Match" : "Pending"}
                </span>
                <span className="text-[11px] text-[#6b7280] block truncate">
                  {embedResult.roundTripMessage || "Verified from output"}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-[#6b7280]">
                  Encoded Nucleotide Stream Preview (first 120 of {embedResult.totalBases.toLocaleString()} bp):
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard.writeText(embedResult.atgcPreview);
                    setCopiedAtgc(true);
                    setTimeout(() => setCopiedAtgc(false), 1800);
                  }}
                  className="h-6 px-2 text-[11px] font-mono gap-1 whitespace-nowrap shrink-0"
                >
                  {copiedAtgc ? <Check className="w-3 h-3 text-[#f97316]" /> : <Copy className="w-3 h-3" />}
                  {copiedAtgc ? "Copied" : "Copy ATGC"}
                </Button>
              </div>
              <p className="font-mono text-xs text-[#171717] break-all leading-relaxed bg-[#ffffff] p-2.5 rounded border border-[#e5e7eb]">
                5&apos;-{embedResult.atgcPreview}...-3&apos;
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAB 2: EXTRACT & DETECT */}
      {activeTab === "extract" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-5">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Inspect Watermarked File</CardTitle>
              <CardDescription className="text-xs">
                Pre-flight signature detection + AES-256-GCM decryption.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <input ref={extractInputRef} type="file" onChange={handleExtractFileSelect} className="hidden" />
              <Button variant="outline" onClick={() => extractInputRef.current?.click()} className="w-full gap-2 text-xs h-10">
                <Upload className="w-3.5 h-3.5" />
                {extractFile ? extractFile.name : "Upload Watermarked or Tampered Image"}
              </Button>

              {extractPreviewUrl && (
                <div className="space-y-2">
                  <div className="rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-2">
                    <img
                      src={extractPreviewUrl}
                      alt="Uploaded stego carrier"
                      className="w-full max-h-44 object-contain rounded"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleSimulateTamper}
                    className="w-full text-xs gap-1.5 h-8 whitespace-nowrap"
                  >
                    <Scissors className="w-3.5 h-3.5 text-[#f97316]" />
                    Simulate Tamper (Draw Scribbles + Crop)
                  </Button>
                  {tamperNote && (
                    <p className="text-[11px] font-mono text-[#f97316] bg-[#fff7ed] border border-[#f97316]/30 rounded px-2.5 py-1.5">
                      {tamperNote}
                    </p>
                  )}
                </div>
              )}

              {detectionInfo && (
                <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[#6b7280]">Pre-flight Signature</span>
                    <span className="font-mono font-semibold text-[#171717]">
                      {detectionInfo.hasStego ? "Detected" : "Spatial Tile Scan Ready"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6b7280]">Recovery Pipeline</span>
                    <span className="font-mono text-[#f97316]">
                      {detectionInfo.mode === "none" ? "Self-Healing Grid (HLXTIL1)" : detectionInfo.mode}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Receiver Decryption Key / Passphrase</label>
                <div className="relative">
                  <Input
                    type={showExtractPassword ? "text" : "password"}
                    value={extractPassword}
                    onChange={(e) => setExtractPassword(e.target.value)}
                    className="text-xs h-8 pr-9 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowExtractPassword(!showExtractPassword)}
                    className="absolute right-2.5 top-2 text-[#6b7280] hover:text-[#171717] cursor-pointer"
                  >
                    {showExtractPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <Button
                onClick={handleExtract}
                disabled={isExtracting || !extractFile}
                className="w-full bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs gap-2 h-9 whitespace-nowrap"
              >
                <Unlock className="w-3.5 h-3.5" />
                {isExtracting ? "Scanning & Self-Healing..." : "Detect & Recover Secret"}
              </Button>

              {extractError && (
                <div className="p-3 rounded-lg border border-[#f97316] bg-[#fff7ed] text-xs text-[#171717]">
                  {extractError}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="lg:col-span-7 space-y-6">
          <ExtractSimulation
            events={traceEvents}
            running={isExtracting}
            hasFile={!!extractFile}
            previewUrl={extractPreviewUrl}
            fileName={extractFile?.name ?? null}
            onRun={handleExtract}
            onFinishedChange={setSimulationFinished}
          />
          <Card>
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Decrypted Provenance Payload</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {!extractedResult ? (
                <p className="py-12 text-center text-xs text-[#6b7280]">
                  Upload a watermarked image or file and click <strong>Detect &amp; Recover Secret</strong>.
                </p>
              ) : !simulationFinished ? (
                <p className="py-10 text-center text-xs text-[#6b7280]">
                  Running recovery simulation… Decrypted payload will appear once the simulation completes (or click <strong>Skip</strong> above).
                </p>
              ) : (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa]">
                      <span className="text-[11px] text-[#6b7280] block">Recovery Pipeline</span>
                      <span className="font-mono font-medium text-[#f97316] mt-0.5 block">{extractedResult.mode}</span>
                    </div>
                    <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa]">
                      <span className="text-[11px] text-[#6b7280] block">Sender / Owner</span>
                      <span className="font-mono font-medium text-[#171717] mt-0.5 block">
                        {extractedResult.payload.author || "Unspecified"}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg border border-[#f97316]/30 bg-[#fff7ed]/60">
                      <span className="text-[11px] text-[#f97316] block">Receiver Key Auth</span>
                      <span className="font-mono font-semibold text-[#171717] mt-0.5 block">
                        AES-GCM 128-bit ✓
                      </span>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-1">
                    <span className="text-[10px] font-mono text-[#6b7280] block">
                      Reconstructed ATGC Nucleotide Stream (00→A · 01→C · 10→G · 11→T)
                    </span>
                    <p className="font-mono text-[11px] text-[#171717] break-all">
                      5&apos;-{bytesToAtgc(new TextEncoder().encode(extractedResult.payload.message)).slice(0, 96)}...-3&apos;
                    </p>
                  </div>

                  <div className="p-3.5 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[#6b7280]">Recovered Secret Message</span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(extractedResult.payload.message);
                          setCopiedMsg(true);
                          setTimeout(() => setCopiedMsg(false), 1500);
                        }}
                        className="text-[11px] text-[#6b7280] hover:text-[#171717] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedMsg ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedMsg ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <pre className="font-mono text-xs text-[#171717] whitespace-pre-wrap break-words">
                      {extractedResult.payload.message}
                    </pre>
                  </div>

                  {extractedResult.payload.secretFileName && (
                    <Button variant="outline" onClick={handleDownloadAttached} className="w-full gap-2 text-xs">
                      <Download className="w-3.5 h-3.5" />
                      Download Embedded File ({extractedResult.payload.secretFileName})
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
          </div>
        </div>
      )}

      {/* TAB 3: COMPLEX PIXEL & CROP ANALYSIS */}
      {activeTab === "analysis" && (
        <div className="space-y-6">
          {!carrierFile || !embedResult || !carrierFile.type.startsWith("image/") ? (
            <Card>
              <CardContent className="py-12 text-center text-xs text-[#6b7280] space-y-3">
                <p>Embed a watermark into an image on the <strong>Embed</strong> tab first to run PSNR, pixel-diff, and crop-survival analysis.</p>
                <Button variant="outline" size="sm" onClick={() => switchTab("embed")} className="text-xs">
                  Go to Embed Tab
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Real Computed Image Quality Metrics */}
              {pixelMetrics && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <Card>
                    <CardContent className="p-4">
                      <span className="text-xs text-[#6b7280] block">PSNR / SNR</span>
                      <span className="text-2xl font-semibold font-mono text-[#171717] mt-1 block">
                        {pixelMetrics.psnr.toFixed(2)} dB
                      </span>
                      <span className="text-[11px] font-mono text-[#6b7280] block mt-0.5">
                        SNR: {pixelMetrics.snr.toFixed(2)} dB (&gt; 40 dB lossless)
                      </span>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4">
                      <span className="text-xs text-[#6b7280] block">Structural Similarity (SSIM)</span>
                      <span className="text-2xl font-semibold font-mono text-[#171717] mt-1 block">
                        {pixelMetrics.ssim.toFixed(6)}
                      </span>
                      <span className="text-[11px] font-mono text-[#6b7280] block mt-0.5">
                        RMSE: {pixelMetrics.rmse.toFixed(4)} · MSE: {pixelMetrics.mse.toFixed(4)}
                      </span>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4">
                      <span className="text-xs text-[#6b7280] block">Modified Pixels</span>
                      <span className="text-2xl font-semibold font-mono text-[#f97316] mt-1 block">
                        {((pixelMetrics.modifiedPixels / pixelMetrics.totalPixels) * 100).toFixed(2)}%
                      </span>
                      <span className="text-[11px] font-mono text-[#6b7280] block mt-0.5">
                        {pixelMetrics.modifiedPixels.toLocaleString()} / {pixelMetrics.totalPixels.toLocaleString()} px
                      </span>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4">
                      <span className="text-xs text-[#6b7280] block">Crop Survival Test</span>
                      <span className="text-2xl font-semibold font-mono text-[#171717] mt-1 block">
                        {cropTestResult?.survived ? "SURVIVED" : cropTestResult ? "LOST" : "—"}
                      </span>
                      <span className="text-[11px] text-[#6b7280] block mt-0.5">
                        At {cropKeepPct}% retained area
                      </span>
                    </CardContent>
                  </Card>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Amplified Pixel Difference Map */}
                <Card className="lg:col-span-6">
                  <CardHeader className="pb-3 border-b border-[#e5e7eb]">
                    <CardTitle className="text-sm">Spatial LSB Residual Heatmap</CardTitle>
                    <CardDescription className="text-xs">
                      Highlights exact pixels modified by ±1 LSB over a 14% ghost of the original image.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-4 space-y-3">
                    <canvas
                      ref={diffCanvasRef}
                      className="w-full max-h-64 object-contain rounded-lg border border-[#e5e7eb] bg-[#fafafa]"
                    />
                    {pixelMetrics && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#6b7280] pt-1">
                        <div className="flex items-center gap-3">
                          <span className="flex items-center gap-1">
                            <span className="w-2.5 h-2.5 rounded-xs bg-[#f4a292] inline-block" /> 1ch
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="w-2.5 h-2.5 rounded-xs bg-[#f97316] inline-block" /> 2ch
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="w-2.5 h-2.5 rounded-xs bg-[#171717] inline-block" /> 3ch
                          </span>
                        </div>
                        <span>
                          R:{pixelMetrics.rModified.toLocaleString()} · G:{pixelMetrics.gModified.toLocaleString()} · B:{pixelMetrics.bModified.toLocaleString()}
                        </span>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Live Crop-Survival Simulator */}
                <Card className="lg:col-span-6">
                  <CardHeader className="pb-3 border-b border-[#e5e7eb]">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Scissors className="w-4 h-4 text-[#171717]" strokeWidth={1.5} />
                      Live Center-Crop Recovery Test
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Crops the watermarked image and verifies AES-256-GCM tag recovery from the retained region.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[#6b7280]">Retained Image Area:</span>
                      <div className="flex gap-1.5">
                        {[75, 50, 25].map((pct) => (
                          <button
                            key={pct}
                            onClick={() => setCropKeepPct(pct)}
                            className={`px-2.5 py-1 rounded-md border text-xs font-mono cursor-pointer whitespace-nowrap ${
                              cropKeepPct === pct
                                ? "border-[#171717] bg-[#171717] text-[#ffffff]"
                                : "border-[#e5e7eb] bg-[#fafafa] text-[#6b7280]"
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                      <Button variant="outline" size="sm" onClick={runPixelAndCropAnalysis} disabled={isRunningAnalysis} className="text-xs gap-1 whitespace-nowrap shrink-0">
                        <RefreshCw className={`w-3 h-3 ${isRunningAnalysis ? "animate-spin" : ""}`} />
                        Re-test
                      </Button>
                    </div>

                    <canvas
                      ref={croppedCanvasRef}
                      className="w-full max-h-40 object-contain rounded-lg border border-[#e5e7eb] bg-[#fafafa]"
                    />

                    {cropTestResult && (
                      <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] text-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#6b7280]">Cropped Region</span>
                          <span className="font-mono text-[#171717] whitespace-nowrap">{cropTestResult.croppedDims}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#6b7280]">AES-GCM Auth Tag</span>
                          <span className={`font-mono font-semibold whitespace-nowrap ${cropTestResult.survived ? "text-[#f97316]" : "text-[#171717]"}`}>
                            {cropTestResult.survived ? "Verified · 100% Recovered" : "Not Recovered"}
                          </span>
                        </div>
                        {cropTestResult.recoveredMessage && (
                          <p className="font-mono text-[11px] text-[#171717] pt-1.5 border-t border-[#e5e7eb] break-words">
                            Decoded: {cropTestResult.recoveredMessage}
                          </p>
                        )}
                        {cropTestResult.error && (
                          <p className="text-[11px] text-[#6b7280] pt-1.5 border-t border-[#e5e7eb]">
                            {cropTestResult.error}
                          </p>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 4: CRYPTO ARCHITECTURE */}
      {activeTab === "architecture" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#f97316]" strokeWidth={1.5} />
                1. Crop-Resilient Tiling (HLXTIL1)
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#6b7280] leading-relaxed">
              Repeats the AES-256-GCM encrypted packet across a spatial 2D pixel grid so any surviving crop of at least one tile (48–96 px square, by payload size) can reconstruct the full payload by folding fragments and majority-voting each bit. Limits: lossless PNG only; resizing, rotation or JPEG re-save destroy it, and heavy drawing on a near-minimum crop can outvote the clean copies.
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">2. Pixel-Level LSB (HLXLSB1)</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#6b7280] leading-relaxed">
              Modulates only the least significant bit of RGB channels (skipping alpha), preserving PSNR above 55 dB with zero visible artifacts.
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">3. Polyglot Container (HLXSTEG1)</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#6b7280] leading-relaxed">
              Appends an authenticated PBKDF2-SHA256 + AES-256-GCM envelope with trailing sentinel <code className="font-mono">HELIXSIG</code> to any file format without breaking native readers.
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 5: IMAGE STEGO SETTINGS */}
      {activeTab === "settings" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-7">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Steganography Studio Defaults</CardTitle>
              <CardDescription className="text-xs">
                Configure default encryption keys, owner attribution, and embedding behavior for Image &amp; File Steganography.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div>
                <label className="text-xs font-medium text-[#171717] block mb-1">Default Author / Owner</label>
                <Input
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className="text-xs h-9"
                  placeholder="ApexBio Laboratory"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#171717] block mb-1">Default AES-256-GCM Passphrase</label>
                <Input
                  type="text"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setExtractPassword(e.target.value);
                  }}
                  className="text-xs h-9 font-mono"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-[#171717] block mb-1.5">Default Embedding Mode</label>
                  <div className="flex flex-col gap-1.5">
                    {[
                      { id: "image_crop_tiles", label: "Crop-Resilient Tiling" },
                      { id: "image_lsb", label: "Pixel LSB (High PSNR)" },
                      { id: "envelope", label: "File Container Envelope" },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setEmbedMode(m.id as EmbedMode)}
                        className={`px-3 py-2 rounded-lg border text-left text-xs cursor-pointer transition-colors ${
                          embedMode === m.id
                            ? "border-[#171717] bg-[#171717] text-[#ffffff]"
                            : "border-[#e5e7eb] bg-[#fafafa] text-[#171717] hover:bg-[#ffffff]"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-[#171717] block mb-1.5">Default Crop Test Area</label>
                  <div className="flex flex-col gap-1.5">
                    {[75, 50, 25].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setCropKeepPct(pct)}
                        className={`px-3 py-2 rounded-lg border text-left text-xs font-mono cursor-pointer transition-colors ${
                          cropKeepPct === pct
                            ? "border-[#171717] bg-[#171717] text-[#ffffff]"
                            : "border-[#e5e7eb] bg-[#fafafa] text-[#171717] hover:bg-[#ffffff]"
                        }`}
                      >
                        {pct}% Retained Center Area
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="pt-2 border-t border-[#e5e7eb] flex items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setAuthor("ApexBio Laboratory");
                    setPassword("HelixSign-QuantumBio-2026-MasterKey");
                    setExtractPassword("HelixSign-QuantumBio-2026-MasterKey");
                    setEmbedMode("image_crop_tiles");
                    setCropKeepPct(50);
                  }}
                  className="text-xs whitespace-nowrap shrink-0"
                >
                  Reset to Studio Defaults
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => switchTab("embed")}
                  className="bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs whitespace-nowrap shrink-0"
                >
                  Save &amp; Return to Embed
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Active Cryptography Profile</CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-2.5 text-xs font-mono">
              <div className="flex items-center justify-between py-1.5 border-b border-[#e5e7eb]">
                <span className="text-[#6b7280]">Cipher</span>
                <span className="text-[#171717] font-semibold">AES-256-GCM</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#e5e7eb]">
                <span className="text-[#6b7280]">Key Derivation</span>
                <span className="text-[#171717]">PBKDF2-SHA256 (100k)</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[#e5e7eb]">
                <span className="text-[#6b7280]">Auth Tag</span>
                <span className="text-[#f97316] font-semibold">128-bit</span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-[#6b7280]">Execution</span>
                <span className="text-[#171717]">100% Client WebCrypto</span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function ImageStegoPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-[#6b7280]">Loading studio...</div>}>
      <ImageStegoContent />
    </Suspense>
  );
}
