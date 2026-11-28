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
  universalExtract,
  type StegoPayload,
  type StegoDetectionResult,
} from "@/lib/universalStego";

type EmbedMode = "image_crop_tiles" | "image_lsb" | "envelope";
type ActiveTab = "embed" | "extract" | "analysis" | "architecture";

interface PixelMetrics {
  width: number;
  height: number;
  mse: number;
  psnr: number;
  modifiedChannelsPct: number;
  rMse: number;
  gMse: number;
  bMse: number;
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

function ImageStegoContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlTab = (searchParams.get("tab") as ActiveTab) || "embed";

  const [activeTab, setActiveTab] = useState<ActiveTab>(
    ["embed", "extract", "analysis", "architecture"].includes(urlTab) ? urlTab : "embed"
  );

  useEffect(() => {
    if (["embed", "extract", "analysis", "architecture"].includes(urlTab)) {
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
  const [embedResult, setEmbedResult] = useState<{
    blob: Blob;
    url: string;
    fileName: string;
    sha256: string;
    usedMode: string;
  } | null>(null);

  // Extract states
  const extractInputRef = useRef<HTMLInputElement>(null);
  const [extractFile, setExtractFile] = useState<File | null>(null);
  const [extractPassword, setExtractPassword] = useState<string>("HelixSign-QuantumBio-2026-MasterKey");
  const [showExtractPassword, setShowExtractPassword] = useState<boolean>(false);
  const [detectionInfo, setDetectionInfo] = useState<StegoDetectionResult | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractedResult, setExtractedResult] = useState<{ payload: StegoPayload; mode: string } | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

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

  const fileToCanvas = async (blobOrFile: Blob): Promise<HTMLCanvasElement> => {
    const bitmap = await createImageBitmap(blobOrFile);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not acquire 2D canvas context.");
    ctx.drawImage(bitmap, 0, 0);
    return canvas;
  };

  const handleCarrierSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCarrierFile(file);
    setEmbedError(null);
    setEmbedResult(null);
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

      let outBlob: Blob;
      let outName = carrierFile.name;
      let usedMode = "";

      if (embedMode === "image_crop_tiles") {
        if (!carrierFile.type.startsWith("image/")) {
          throw new Error("Crop-Resilient Tiling requires an image carrier.");
        }
        const canvas = await fileToCanvas(carrierFile);
        outBlob = await embedCropResilientTiles(canvas, payload, pass);
        outName = `${carrierFile.name.replace(/\.[^.]+$/, "")}_tiled.png`;
        usedMode = "Crop-Resilient Spatial Tiling";
      } else if (embedMode === "image_lsb") {
        if (!carrierFile.type.startsWith("image/")) {
          throw new Error("Pixel LSB mode requires an image carrier.");
        }
        const canvas = await fileToCanvas(carrierFile);
        outBlob = await embedImageLsb(canvas, payload, pass);
        outName = `${carrierFile.name.replace(/\.[^.]+$/, "")}_lsb.png`;
        usedMode = "Pixel-Level LSB (AES-256-GCM)";
      } else {
        const buf = await carrierFile.arrayBuffer();
        outBlob = await embedEnvelopeStego(buf, payload, pass, carrierFile.type);
        outName = `watermarked_${carrierFile.name}`;
        usedMode = "Universal Polyglot Container";
      }

      const outBuf = await outBlob.arrayBuffer();
      const sha256 = await computeSha256(outBuf);

      setEmbedResult({
        blob: outBlob,
        url: URL.createObjectURL(outBlob),
        fileName: outName,
        sha256,
        usedMode,
      });
    } catch (err: any) {
      setEmbedError(err?.message || "Failed to embed watermark.");
    } finally {
      setIsEmbedding(false);
    }
  };

  const handleExtractFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtractFile(file);
    setExtractError(null);
    setExtractedResult(null);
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
    setExtractPassword(password);
    setExtractError(null);
    setExtractedResult(null);
    const det = await detectStego(f);
    setDetectionInfo(det);
    switchTab("extract");
  };

  const handleExtract = async () => {
    if (!extractFile) {
      setExtractError("Please upload a watermarked file to extract.");
      return;
    }
    setIsExtracting(true);
    setExtractError(null);
    setExtractedResult(null);
    try {
      const res = await universalExtract(
        extractFile,
        extractPassword || "HelixSign-QuantumBio-2026-MasterKey"
      );
      setExtractedResult(res);
    } catch (err: any) {
      setExtractError(err?.message || "Extraction failed. Check passphrase or file integrity.");
    } finally {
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
      let modifiedChannels = 0;
      const totalPixels = W * H;

      const diffCanvas = diffCanvasRef.current;
      let diffImg: ImageData | null = null;
      if (diffCanvas) {
        diffCanvas.width = W;
        diffCanvas.height = H;
        diffImg = diffCanvas.getContext("2d")!.createImageData(W, H);
      }

      for (let p = 0; p < totalPixels; p++) {
        const idx = p * 4;
        const dr = stegoData[idx] - origData[idx];
        const dg = stegoData[idx + 1] - origData[idx + 1];
        const db = stegoData[idx + 2] - origData[idx + 2];

        sumSqR += dr * dr;
        sumSqG += dg * dg;
        sumSqB += db * db;

        if (dr !== 0) modifiedChannels++;
        if (dg !== 0) modifiedChannels++;
        if (db !== 0) modifiedChannels++;

        if (diffImg) {
          // Amplify pixel delta x64 on clean white background (coral highlight where edited)
          const mag = Math.min(255, (Math.abs(dr) + Math.abs(dg) + Math.abs(db)) * 48);
          diffImg.data[idx] = mag > 0 ? 232 : 250;
          diffImg.data[idx + 1] = mag > 0 ? Math.max(80, 122 - Math.floor(mag * 0.2)) : 250;
          diffImg.data[idx + 2] = mag > 0 ? Math.max(70, 100 - Math.floor(mag * 0.2)) : 250;
          diffImg.data[idx + 3] = 255;
        }
      }

      if (diffCanvas && diffImg) {
        diffCanvas.getContext("2d")!.putImageData(diffImg, 0, 0);
      }

      const mse = (sumSqR + sumSqG + sumSqB) / (totalPixels * 3);
      const psnr = mse === 0 ? 99.9 : 10 * Math.log10((255 * 255) / mse);

      setPixelMetrics({
        width: W,
        height: H,
        mse,
        psnr,
        modifiedChannelsPct: (modifiedChannels / (totalPixels * 3)) * 100,
        rMse: sumSqR / totalPixels,
        gMse: sumSqG / totalPixels,
        bMse: sumSqB / totalPixels,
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
        const recovered = await extractCropResilientTiles(
          cCanvas,
          password || "HelixSign-QuantumBio-2026-MasterKey"
        );
        setCropTestResult({
          survived: true,
          croppedDims: `${cropW}×${cropH} px (${cropKeepPct}% area retained)`,
          recoveredMessage: recovered.message,
        });
      } catch (err: any) {
        setCropTestResult({
          survived: false,
          croppedDims: `${cropW}×${cropH} px (${cropKeepPct}% area retained)`,
          error: err?.message || "Crop-resilient tiles not found (use Crop-Resilient Tiling mode to survive cropping).",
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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#e5e7eb] pb-4">
        <div>
          <p className="text-xs font-medium text-[#e87a64] mb-1">HelixSign Media · AES-256-GCM</p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">
            Image &amp; File Steganography Studio
          </h1>
          <p className="text-sm text-[#6b7280] mt-1">
            Embed encrypted payloads, verify signatures, and run pixel distortion (PSNR/MSE) &amp; crop-survival analysis.
          </p>
        </div>

        {/* Tab Bar */}
        <div className="flex flex-wrap rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-1 gap-1">
          {[
            { id: "embed", label: "Embed" },
            { id: "extract", label: "Extract & Detect" },
            { id: "analysis", label: "Pixel & Crop Analysis" },
            { id: "architecture", label: "Architecture" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => switchTab(t.id as ActiveTab)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors duration-150 ${
                activeTab === t.id
                  ? "bg-[#ffffff] text-[#171717] border border-[#e5e7eb]"
                  : "text-[#6b7280] hover:text-[#171717] border border-transparent"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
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
                    { id: "image_crop_tiles", label: "Crop-Resilient", note: "Survives cropping" },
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

              {embedError && (
                <div className="p-3 rounded-lg border border-[#e87a64] bg-[#fdf2f0] text-xs text-[#171717]">
                  {embedError}
                </div>
              )}

              {embedResult && (
                <div className="p-3.5 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#6b7280]">Mode Used</span>
                    <span className="font-mono font-medium text-[#e87a64]">{embedResult.usedMode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6b7280]">Output Size</span>
                    <span className="font-mono text-[#171717]">{formatBytes(embedResult.blob.size)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6b7280]">Output SHA-256</span>
                    <span className="font-mono text-[#171717]">{embedResult.sha256.slice(0, 20)}...</span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href={embedResult.url}
                      download={embedResult.fileName}
                      className="inline-flex items-center justify-center flex-1 h-8 rounded-lg bg-[#171717] hover:bg-[#262626] text-xs font-medium text-[#ffffff] gap-1.5 px-3"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </a>
                    {carrierFile?.type.startsWith("image/") && (
                      <Button variant="outline" size="sm" onClick={() => switchTab("analysis")} className="h-8 text-xs gap-1.5">
                        <BarChart3 className="w-3.5 h-3.5" />
                        Analyze PSNR &amp; Crop
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={handleLoadWatermarkedIntoExtractor} className="h-8 text-xs gap-1.5">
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
                {extractFile ? extractFile.name : "Upload Watermarked Image or File"}
              </Button>

              {detectionInfo && (
                <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[#6b7280]">Pre-flight Signature</span>
                    <span className="font-mono font-semibold text-[#171717]">
                      {detectionInfo.hasStego ? "Detected" : "Not Found"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6b7280]">Detected Mode</span>
                    <span className="font-mono text-[#e87a64]">{detectionInfo.mode}</span>
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Decryption Passphrase</label>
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
                className="w-full bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs gap-2 h-9"
              >
                <Unlock className="w-3.5 h-3.5" />
                {isExtracting ? "Decrypting..." : "Detect & Extract Payload"}
              </Button>

              {extractError && (
                <div className="p-3 rounded-lg border border-[#e87a64] bg-[#fdf2f0] text-xs text-[#171717]">
                  {extractError}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Decrypted Provenance Payload</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {!extractedResult ? (
                <p className="py-12 text-center text-xs text-[#6b7280]">
                  Upload a watermarked image or file and click <strong>Detect &amp; Extract Payload</strong>.
                </p>
              ) : (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa]">
                      <span className="text-[11px] text-[#6b7280] block">Extraction Method</span>
                      <span className="font-mono font-medium text-[#e87a64] mt-0.5 block">{extractedResult.mode}</span>
                    </div>
                    <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa]">
                      <span className="text-[11px] text-[#6b7280] block">Author / Owner</span>
                      <span className="font-mono font-medium text-[#171717] mt-0.5 block">
                        {extractedResult.payload.author || "Unspecified"}
                      </span>
                    </div>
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
                      <span className="text-xs text-[#6b7280] block">PSNR (Perceptual Quality)</span>
                      <span className="text-2xl font-semibold font-mono text-[#171717] mt-1 block">
                        {pixelMetrics.psnr.toFixed(2)} dB
                      </span>
                      <span className="text-[11px] text-[#6b7280] block mt-0.5">&gt; 40 dB = visually identical</span>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4">
                      <span className="text-xs text-[#6b7280] block">Mean Squared Error (MSE)</span>
                      <span className="text-2xl font-semibold font-mono text-[#171717] mt-1 block">
                        {pixelMetrics.mse.toFixed(4)}
                      </span>
                      <span className="text-[11px] text-[#6b7280] block mt-0.5">
                        R:{pixelMetrics.rMse.toFixed(2)} G:{pixelMetrics.gMse.toFixed(2)} B:{pixelMetrics.bMse.toFixed(2)}
                      </span>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4">
                      <span className="text-xs text-[#6b7280] block">Modified RGB Channels</span>
                      <span className="text-2xl font-semibold font-mono text-[#e87a64] mt-1 block">
                        {pixelMetrics.modifiedChannelsPct.toFixed(2)}%
                      </span>
                      <span className="text-[11px] text-[#6b7280] block mt-0.5">
                        {pixelMetrics.width}×{pixelMetrics.height} px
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
                    <CardTitle className="text-sm">Amplified Pixel Diff Map (×48 Gain)</CardTitle>
                    <CardDescription className="text-xs">
                      Coral pixels show exact spatial locations modified by the steganographic encoder.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-4">
                    <canvas
                      ref={diffCanvasRef}
                      className="w-full max-h-64 object-contain rounded-lg border border-[#e5e7eb] bg-[#fafafa]"
                    />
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
                      Crops the watermarked image and tests if the encrypted payload is still recoverable.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-4 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[#6b7280]">Retained Image Area:</span>
                      <div className="flex gap-1.5">
                        {[75, 50, 25].map((pct) => (
                          <button
                            key={pct}
                            onClick={() => setCropKeepPct(pct)}
                            className={`px-2.5 py-1 rounded-md border text-xs font-mono cursor-pointer ${
                              cropKeepPct === pct
                                ? "border-[#171717] bg-[#171717] text-[#ffffff]"
                                : "border-[#e5e7eb] bg-[#fafafa] text-[#6b7280]"
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                      <Button variant="outline" size="sm" onClick={runPixelAndCropAnalysis} disabled={isRunningAnalysis} className="text-xs gap-1">
                        <RefreshCw className={`w-3 h-3 ${isRunningAnalysis ? "animate-spin" : ""}`} />
                        Re-test
                      </Button>
                    </div>

                    <canvas
                      ref={croppedCanvasRef}
                      className="w-full max-h-40 object-contain rounded-lg border border-[#e5e7eb] bg-[#fafafa]"
                    />

                    {cropTestResult && (
                      <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] text-xs space-y-1">
                        <div className="flex justify-between">
                          <span className="text-[#6b7280]">Cropped Dimensions</span>
                          <span className="font-mono text-[#171717]">{cropTestResult.croppedDims}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#6b7280]">Watermark Recovery</span>
                          <span className={`font-mono font-semibold ${cropTestResult.survived ? "text-[#e87a64]" : "text-[#171717]"}`}>
                            {cropTestResult.survived ? "Recovered 100%" : "Not Recovered"}
                          </span>
                        </div>
                        {cropTestResult.recoveredMessage && (
                          <p className="font-mono text-[11px] text-[#171717] pt-1 border-t border-[#e5e7eb] truncate">
                            Decoded: {cropTestResult.recoveredMessage}
                          </p>
                        )}
                        {cropTestResult.error && (
                          <p className="text-[11px] text-[#6b7280] pt-1 border-t border-[#e5e7eb]">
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
                <Layers className="w-4 h-4 text-[#e87a64]" strokeWidth={1.5} />
                1. Crop-Resilient Tiling (HLXTIL1)
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#6b7280] leading-relaxed">
              Repeats the AES-256-GCM encrypted packet across a spatial 2D pixel grid so any surviving cropped region can reconstruct the complete ownership payload.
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
