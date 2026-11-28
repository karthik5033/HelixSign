"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import { Upload, Download, Lock, Unlock, ArrowLeft, FileText } from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  embedEnvelopeStego,
  embedImageLsb,
  embedCropResilientTiles,
  detectStego,
  universalExtract,
  type StegoPayload,
} from "@/lib/universalStego";

type EmbedMode = "image_lsb" | "image_crop_tiles" | "envelope";

export default function ImageStegoPage() {
  const carrierInputRef = useRef<HTMLInputElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<"embed" | "extract">("embed");
  const [embedMode, setEmbedMode] = useState<EmbedMode>("image_lsb");

  const [carrierFile, setCarrierFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [secretMessage, setSecretMessage] = useState<string>("Owner: ApexBio Lab | Asset: Construct-Release-v2");
  const [author, setAuthor] = useState<string>("ApexBio Laboratory");
  const [passphrase, setPassphrase] = useState<string>("");

  const [attachedFile, setAttachedFile] = useState<{ name: string; type: string; base64: string } | null>(null);

  const [outputBlobUrl, setOutputBlobUrl] = useState<string | null>(null);
  const [outputFileName, setOutputFileName] = useState<string>("watermarked.png");
  const [extracted, setExtracted] = useState<{ payload: StegoPayload; mode: string } | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleCarrierSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCarrierFile(file);
    setOutputBlobUrl(null);
    setExtracted(null);
    setStatusMsg(null);

    if (file.type.startsWith("image/")) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl(null);
      setEmbedMode("envelope");
    }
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

  const fileToCanvas = async (file: File): Promise<HTMLCanvasElement> => {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not initialize 2D canvas.");
    ctx.drawImage(bitmap, 0, 0);
    return canvas;
  };

  const handleEmbed = async () => {
    if (!carrierFile) {
      setStatusMsg("Please upload a carrier image or file first.");
      return;
    }
    setIsProcessing(true);
    setStatusMsg(null);
    setOutputBlobUrl(null);

    try {
      const payload: StegoPayload = {
        message: secretMessage,
        author: author.trim() || undefined,
        carrierType: carrierFile.type || "application/octet-stream",
        secretFileName: attachedFile?.name,
        secretFileType: attachedFile?.type,
        secretFileDataBase64: attachedFile?.base64,
      };
      const pass = passphrase.trim() || undefined;

      let outBlob: Blob;
      let outName = carrierFile.name;

      if (embedMode === "image_lsb") {
        if (!carrierFile.type.startsWith("image/")) {
          throw new Error("Pixel LSB mode requires an image file. Switch to Universal File Container for other files.");
        }
        const canvas = await fileToCanvas(carrierFile);
        outBlob = await embedImageLsb(canvas, payload, pass);
        outName = `${carrierFile.name.replace(/\.[^.]+$/, "")}_lsb.png`;
      } else if (embedMode === "image_crop_tiles") {
        if (!carrierFile.type.startsWith("image/")) {
          throw new Error("Crop-Resilient Tiling mode requires an image file.");
        }
        const canvas = await fileToCanvas(carrierFile);
        outBlob = await embedCropResilientTiles(canvas, payload, pass);
        outName = `${carrierFile.name.replace(/\.[^.]+$/, "")}_tiled.png`;
      } else {
        const buffer = await carrierFile.arrayBuffer();
        outBlob = await embedEnvelopeStego(buffer, payload, pass, carrierFile.type);
        outName = `watermarked_${carrierFile.name}`;
      }

      setOutputBlobUrl(URL.createObjectURL(outBlob));
      setOutputFileName(outName);
      setStatusMsg(`AES-256-GCM watermark embedded cleanly (${(outBlob.size / 1024).toFixed(1)} KB).`);
    } catch (err: any) {
      setStatusMsg(err?.message || "Failed to embed watermark.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleExtract = async () => {
    if (!carrierFile) {
      setStatusMsg("Please upload a watermarked image or file to inspect.");
      return;
    }
    setIsProcessing(true);
    setStatusMsg(null);
    setExtracted(null);

    try {
      const pass = passphrase.trim() || undefined;
      const detection = await detectStego(carrierFile);
      const result = await universalExtract(carrierFile, pass);
      setExtracted(result);
      setStatusMsg(
        detection.hasStego
          ? `Detected & decrypted (${result.mode}).`
          : `Decrypted (${result.mode}).`
      );
    } catch (err: any) {
      setStatusMsg(err?.message || "Could not extract watermark from this file.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadAttachedFile = () => {
    const p = extracted?.payload;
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

  return (
    <div className="min-h-screen bg-[#ffffff] text-[#171717] flex flex-col font-sans">
      <header className="w-full border-b border-[#e5e7eb] bg-[#ffffff]">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/products" className="flex items-center gap-2">
            <AppLogo size="md" />
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/products">
              <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5">
                <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
                All Products
              </Button>
            </Link>
            <Link href="/stamp">
              <Button size="sm" className="h-8 text-xs bg-[#171717] hover:bg-[#262626] text-[#ffffff]">
                Switch to DNA Studio
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto w-full px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#e5e7eb] pb-4">
          <div>
            <p className="text-xs font-medium text-[#e87a64] mb-1">HelixSign Media · AES-256-GCM</p>
            <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">
              Image &amp; File Steganography
            </h1>
            <p className="text-sm text-[#6b7280] mt-1">
              Hide encrypted messages or secret files inside images (Pixel LSB / Crop-Resilient Tiles) or any file container.
            </p>
          </div>
          <div className="flex rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-1">
            <button
              onClick={() => { setTab("embed"); setStatusMsg(null); }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                tab === "embed" ? "bg-[#ffffff] text-[#171717] border border-[#e5e7eb]" : "text-[#6b7280]"
              }`}
            >
              Embed Payload
            </button>
            <button
              onClick={() => { setTab("extract"); setStatusMsg(null); }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                tab === "extract" ? "bg-[#ffffff] text-[#171717] border border-[#e5e7eb]" : "text-[#6b7280]"
              }`}
            >
              Extract Payload
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Carrier File */}
          <Card className="lg:col-span-6">
            <CardHeader className="pb-3 border-b border-[#e5e7eb] flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm">Carrier Image or File</CardTitle>
                <CardDescription className="text-xs">
                  PNG/JPEG for pixel stego, or any file (PDF, MP4, TXT) for container stego.
                </CardDescription>
              </div>
              <div>
                <input
                  ref={carrierInputRef}
                  type="file"
                  onChange={handleCarrierSelect}
                  className="hidden"
                />
                <Button variant="outline" size="sm" onClick={() => carrierInputRef.current?.click()} className="gap-1.5 text-xs">
                  <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Upload File
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Carrier preview"
                  className="w-full max-h-64 object-contain rounded-lg border border-[#e5e7eb] bg-[#fafafa]"
                />
              ) : carrierFile ? (
                <div className="h-44 rounded-lg border border-[#e5e7eb] bg-[#fafafa] flex flex-col items-center justify-center gap-2 text-xs text-[#171717]">
                  <FileText className="w-6 h-6 text-[#6b7280]" strokeWidth={1.5} />
                  <span className="font-mono font-medium">{carrierFile.name}</span>
                  <span className="text-[#6b7280]">{(carrierFile.size / 1024).toFixed(1)} KB</span>
                </div>
              ) : (
                <div className="h-44 rounded-lg border border-dashed border-[#e5e7eb] bg-[#fafafa] flex items-center justify-center text-xs text-[#6b7280]">
                  No carrier image or file uploaded yet
                </div>
              )}

              {tab === "embed" && (
                <div className="space-y-1.5 pt-2 border-t border-[#e5e7eb]">
                  <span className="text-xs font-medium text-[#6b7280] block">Embedding Method</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "image_lsb", label: "Pixel LSB" },
                      { id: "image_crop_tiles", label: "Crop-Resilient" },
                      { id: "envelope", label: "Any File" },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setEmbedMode(m.id as EmbedMode)}
                        className={`py-1.5 px-2 rounded-md border text-xs font-medium cursor-pointer ${
                          embedMode === m.id
                            ? "border-[#171717] bg-[#171717] text-[#ffffff]"
                            : "border-[#e5e7eb] bg-[#fafafa] text-[#6b7280] hover:text-[#171717]"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Right: Payload / Extract */}
          <Card className="lg:col-span-6">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">
                {tab === "embed" ? "Encrypted Payload (AES-256-GCM)" : "Auto-Detect & Decrypt"}
              </CardTitle>
              <CardDescription className="text-xs">
                {tab === "embed"
                  ? "Enter an ownership message, optional passphrase, or attach a secret file."
                  : "Recovers messages and embedded files across LSB, Crop-Tiles, and Envelope modes."}
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">
                  Passphrase (optional — defaults to workspace key)
                </label>
                <Input
                  type="password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Leave blank for default workspace key"
                  className="text-xs h-8"
                />
              </div>

              {tab === "embed" ? (
                <>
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
                    <input
                      ref={attachInputRef}
                      type="file"
                      onChange={handleAttachSecretFile}
                      className="hidden"
                    />
                    <Button variant="outline" size="sm" onClick={() => attachInputRef.current?.click()} className="text-xs gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      {attachedFile ? `Attached: ${attachedFile.name}` : "Attach Secret File"}
                    </Button>
                    <Button
                      onClick={handleEmbed}
                      disabled={isProcessing}
                      className="bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs gap-1.5"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      {isProcessing ? "Encrypting..." : "Embed Watermark"}
                    </Button>
                  </div>

                  {outputBlobUrl && (
                    <a
                      href={outputBlobUrl}
                      download={outputFileName}
                      className="inline-flex items-center justify-center w-full h-9 rounded-lg border border-[#e87a64] bg-[#fdf2f0] hover:bg-[#fbe8e4] text-xs font-medium text-[#171717] gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5 text-[#e87a64]" />
                      Download {outputFileName}
                    </a>
                  )}
                </>
              ) : (
                <>
                  <Button
                    onClick={handleExtract}
                    disabled={isProcessing}
                    className="w-full bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs gap-1.5"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    {isProcessing ? "Decrypting..." : "Detect & Extract Watermark"}
                  </Button>

                  {extracted && (
                    <div className="p-3.5 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-2 text-xs">
                      <div className="flex justify-between text-[11px] text-[#6b7280]">
                        <span>Mode</span>
                        <span className="font-mono text-[#e87a64] font-medium">{extracted.mode}</span>
                      </div>
                      {extracted.payload.author && (
                        <div className="flex justify-between text-[11px] text-[#6b7280]">
                          <span>Author</span>
                          <span className="font-mono text-[#171717]">{extracted.payload.author}</span>
                        </div>
                      )}
                      <div className="pt-2 border-t border-[#e5e7eb]">
                        <span className="text-[11px] text-[#6b7280] block mb-1">Decrypted Message:</span>
                        <pre className="font-mono text-xs text-[#171717] whitespace-pre-wrap break-words">
                          {extracted.payload.message}
                        </pre>
                      </div>
                      {extracted.payload.secretFileName && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleDownloadAttachedFile}
                          className="w-full text-xs gap-1.5 mt-2 bg-[#ffffff]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download Embedded File ({extracted.payload.secretFileName})
                        </Button>
                      )}
                    </div>
                  )}
                </>
              )}

              {statusMsg && (
                <div className="p-2.5 rounded-lg border border-[#e5e7eb] bg-[#fafafa] text-xs text-[#6b7280]">
                  {statusMsg}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
