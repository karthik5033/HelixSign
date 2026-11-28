"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import { Upload, Download, Lock, Unlock, ArrowLeft } from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

const MAGIC_HEADER = "HXSG1:";

function textToBits(str: string): number[] {
  const bytes = new TextEncoder().encode(str);
  const len = bytes.length;
  const allBytes = new Uint8Array(4 + len);
  allBytes[0] = (len >>> 24) & 0xff;
  allBytes[1] = (len >>> 16) & 0xff;
  allBytes[2] = (len >>> 8) & 0xff;
  allBytes[3] = len & 0xff;
  allBytes.set(bytes, 4);

  const bits: number[] = [];
  for (let i = 0; i < allBytes.length; i++) {
    for (let b = 7; b >= 0; b--) {
      bits.push((allBytes[i] >> b) & 1);
    }
  }
  return bits;
}

function bitsToText(data: Uint8ClampedArray): string | null {
  if (data.length < 32 * 2) return null;
  let len = 0;
  let channelIdx = 0;
  for (let byteIdx = 0; byteIdx < 4; byteIdx++) {
    let val = 0;
    for (let b = 0; b < 8; b++) {
      while (channelIdx % 4 === 3) channelIdx++; // skip alpha channel
      if (channelIdx >= data.length) return null;
      val = (val << 1) | (data[channelIdx] & 1);
      channelIdx++;
    }
    len = (len << 8) | val;
  }

  if (len <= 0 || len > 500000) return null;
  const out = new Uint8Array(len);
  for (let byteIdx = 0; byteIdx < len; byteIdx++) {
    let val = 0;
    for (let b = 0; b < 8; b++) {
      while (channelIdx % 4 === 3) channelIdx++;
      if (channelIdx >= data.length) return null;
      val = (val << 1) | (data[channelIdx] & 1);
      channelIdx++;
    }
    out[byteIdx] = val;
  }

  const decoded = new TextDecoder().decode(out);
  if (!decoded.startsWith(MAGIC_HEADER)) return null;
  return decoded.slice(MAGIC_HEADER.length);
}

export default function ImageStegoPage() {
  const imgInputRef = useRef<HTMLInputElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<"embed" | "extract">("embed");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [stegoUrl, setStegoUrl] = useState<string | null>(null);
  const [secretText, setSecretText] = useState<string>("Owner: ApexBio Lab | Asset: Plasmid-Map-v2");
  const [attachedFileName, setAttachedFileName] = useState<string | null>(null);
  const [extractedPayload, setExtractedPayload] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setStegoUrl(null);
    setExtractedPayload(null);
    setStatusMsg(null);
    e.target.value = "";
  };

  const handleAttachFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || "").slice(0, 8000);
      setAttachedFileName(file.name);
      setSecretText(`[FILE:${file.name}]\n${content}`);
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleEmbed = () => {
    if (!previewUrl) {
      setStatusMsg("Please upload a carrier PNG or JPEG image first.");
      return;
    }
    const img = new window.Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const bits = textToBits(MAGIC_HEADER + secretText);
      const maxBits = Math.floor((imageData.data.length / 4) * 3);
      if (bits.length > maxBits) {
        setStatusMsg(`Payload too large (${bits.length} bits) for this image (${maxBits} bits capacity).`);
        return;
      }

      let channelIdx = 0;
      for (let i = 0; i < bits.length; i++) {
        while (channelIdx % 4 === 3) channelIdx++;
        imageData.data[channelIdx] = (imageData.data[channelIdx] & 0xfe) | bits[i];
        channelIdx++;
      }
      ctx.putImageData(imageData, 0, 0);
      const outUrl = canvas.toDataURL("image/png");
      setStegoUrl(outUrl);
      setStatusMsg(`Embedded ${bits.length} bits losslessly into ${img.width}×${img.height} image.`);
    };
    img.src = previewUrl;
  };

  const handleExtract = () => {
    if (!previewUrl) {
      setStatusMsg("Please upload a watermarked PNG image to extract.");
      return;
    }
    const img = new window.Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = bitsToText(imageData.data);
      if (decoded === null) {
        setExtractedPayload(null);
        setStatusMsg("No HelixSign watermark found in this image.");
      } else {
        setExtractedPayload(decoded);
        setStatusMsg("Watermark payload extracted successfully.");
      }
    };
    img.src = previewUrl;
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
            <p className="text-xs font-medium text-[#e87a64] mb-1">HelixSign Media</p>
            <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">
              Image &amp; File Steganography
            </h1>
            <p className="text-sm text-[#6b7280] mt-1">
              Hide ownership messages or text files inside PNG/JPEG images using lossless pixel LSB encoding.
            </p>
          </div>
          <div className="flex rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-1">
            <button
              onClick={() => setMode("embed")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                mode === "embed" ? "bg-[#ffffff] text-[#171717] border border-[#e5e7eb]" : "text-[#6b7280]"
              }`}
            >
              Embed Payload
            </button>
            <button
              onClick={() => setMode("extract")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                mode === "extract" ? "bg-[#ffffff] text-[#171717] border border-[#e5e7eb]" : "text-[#6b7280]"
              }`}
            >
              Extract Payload
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-6">
            <CardHeader className="pb-3 border-b border-[#e5e7eb] flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm">Carrier Image</CardTitle>
                <CardDescription className="text-xs">Upload a PNG or JPEG image.</CardDescription>
              </div>
              <div>
                <input
                  ref={imgInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={handleImageSelect}
                  className="hidden"
                />
                <Button variant="outline" size="sm" onClick={() => imgInputRef.current?.click()} className="gap-1.5 text-xs">
                  <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Upload Image
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Carrier preview"
                  className="w-full max-h-72 object-contain rounded-lg border border-[#e5e7eb] bg-[#fafafa]"
                />
              ) : (
                <div className="h-56 rounded-lg border border-dashed border-[#e5e7eb] bg-[#fafafa] flex items-center justify-center text-xs text-[#6b7280]">
                  No image uploaded yet
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">
                {mode === "embed" ? "Hidden Message or File" : "Extracted Watermark"}
              </CardTitle>
              <CardDescription className="text-xs">
                {mode === "embed"
                  ? "Type a secret payload or attach a text/FASTA file."
                  : "Decode any embedded HelixSign payload from the uploaded PNG."}
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              {mode === "embed" ? (
                <>
                  <textarea
                    value={secretText}
                    onChange={(e) => setSecretText(e.target.value)}
                    rows={5}
                    className="w-full rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-3 font-mono text-xs text-[#171717] focus:outline-none focus:ring-1 focus:ring-[#171717]"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <input
                      ref={attachInputRef}
                      type="file"
                      accept=".txt,.json,.fasta,.csv,.md"
                      onChange={handleAttachFile}
                      className="hidden"
                    />
                    <Button variant="outline" size="sm" onClick={() => attachInputRef.current?.click()} className="text-xs gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      {attachedFileName ? `Attached: ${attachedFileName}` : "Attach File"}
                    </Button>
                    <Button onClick={handleEmbed} className="bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      Embed into Image
                    </Button>
                  </div>
                  {stegoUrl && (
                    <a
                      href={stegoUrl}
                      download="helixsign_watermarked.png"
                      className="inline-flex items-center justify-center w-full h-9 rounded-lg border border-[#e5e7eb] bg-[#fafafa] hover:bg-[#f4f4f5] text-xs font-medium text-[#171717] gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Watermarked PNG
                    </a>
                  )}
                </>
              ) : (
                <>
                  <Button onClick={handleExtract} className="w-full bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs gap-1.5">
                    <Unlock className="w-3.5 h-3.5" />
                    Extract Watermark from Image
                  </Button>
                  {extractedPayload !== null && (
                    <pre className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] font-mono text-xs text-[#171717] whitespace-pre-wrap max-h-56 overflow-y-auto">
                      {extractedPayload}
                    </pre>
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
