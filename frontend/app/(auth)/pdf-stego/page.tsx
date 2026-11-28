"use client";

import React, { useState, useRef } from "react";
import { Upload, Download, Lock, Unlock, FileText, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  inspectPdfBuffer,
  embedPdfProvenance,
  extractPdfProvenance,
  embedZeroWidthText,
  extractZeroWidthText,
  type PdfInspection,
} from "@/lib/pdfStego";
import type { StegoPayload } from "@/lib/universalStego";

export default function PdfStegoPage() {
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<"pdf" | "text">("pdf");

  // PDF states
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfInspection, setPdfInspection] = useState<PdfInspection | null>(null);
  const [author, setAuthor] = useState("ApexBio Laboratory");
  const [message, setMessage] = useState("Confidential IP Filing · Provenance Verified");
  const [passphrase, setPassphrase] = useState("HelixSign-QuantumBio-2026-MasterKey");
  const [watermarkedPdfUrl, setWatermarkedPdfUrl] = useState<string | null>(null);
  const [watermarkedPdfName, setWatermarkedPdfName] = useState<string>("watermarked.pdf");
  const [extractedPdf, setExtractedPdf] = useState<StegoPayload | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  // Zero-width text states
  const [visibleDocText, setVisibleDocText] = useState(
    "Synthetic Biology Construct Report: pUC19-lacZ passed all expression and stability benchmarks."
  );
  const [hiddenDocTag, setHiddenDocTag] = useState("Owner=ApexBio | DocID=IP-2026-09");
  const [watermarkedText, setWatermarkedText] = useState("");
  const [inspectText, setInspectText] = useState("");
  const [decodedTextTag, setDecodedTextTag] = useState<string | null>(null);
  const [copiedZw, setCopiedZw] = useState(false);

  const handleSelectPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setPdfFile(f);
    setWatermarkedPdfUrl(null);
    setExtractedPdf(null);
    setPdfError(null);
    const buf = await f.arrayBuffer();
    setPdfInspection(await inspectPdfBuffer(buf));
    e.target.value = "";
  };

  const handleEmbedPdf = async () => {
    if (!pdfFile) {
      setPdfError("Upload a PDF document first.");
      return;
    }
    setPdfError(null);
    try {
      const buf = await pdfFile.arrayBuffer();
      const outBlob = await embedPdfProvenance(buf, { message, author }, passphrase);
      setWatermarkedPdfUrl(URL.createObjectURL(outBlob));
      setWatermarkedPdfName(`watermarked_${pdfFile.name}`);
    } catch (err: any) {
      setPdfError(err?.message || "Failed to watermark PDF.");
    }
  };

  const handleExtractPdf = async () => {
    if (!pdfFile) {
      setPdfError("Upload a PDF document first.");
      return;
    }
    setPdfError(null);
    setExtractedPdf(null);
    try {
      const buf = await pdfFile.arrayBuffer();
      const res = await extractPdfProvenance(buf, passphrase);
      setExtractedPdf(res);
    } catch (err: any) {
      setPdfError(err?.message || "No HelixSign provenance tag found in this PDF.");
    }
  };

  const handleEmbedZw = () => {
    const out = embedZeroWidthText(visibleDocText, hiddenDocTag);
    setWatermarkedText(out);
    setInspectText(out);
    setDecodedTextTag(null);
  };

  const handleExtractZw = () => {
    setDecodedTextTag(extractZeroWidthText(inspectText));
  };

  return (
    <div className="p-6 max-w-6xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#e5e7eb] pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <p className="text-xs font-medium text-[#f97316]">HelixSign Docs</p>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#f4f4f5] text-[#6b7280] border border-[#e5e7eb]">
              Beta
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">
            Document &amp; PDF Provenance
          </h1>
          <p className="text-sm text-[#6b7280] mt-1">
            Embed authenticated AES-256-GCM provenance into PDFs or invisible Unicode watermarks into plain-text lab reports.
          </p>
        </div>

        <div className="flex rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-1">
          <button
            onClick={() => setMode("pdf")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              mode === "pdf" ? "bg-[#ffffff] text-[#171717] border border-[#e5e7eb]" : "text-[#6b7280]"
            }`}
          >
            PDF Provenance
          </button>
          <button
            onClick={() => setMode("text")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              mode === "text" ? "bg-[#ffffff] text-[#171717] border border-[#e5e7eb]" : "text-[#6b7280]"
            }`}
          >
            Text Zero-Width
          </button>
        </div>
      </div>

      {mode === "pdf" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-6">
            <CardHeader className="pb-3 border-b border-[#e5e7eb] flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm">PDF Document</CardTitle>
                <CardDescription className="text-xs">Upload a .pdf file to stamp or verify.</CardDescription>
              </div>
              <div>
                <input ref={pdfInputRef} type="file" accept="application/pdf,.pdf" onChange={handleSelectPdf} className="hidden" />
                <Button variant="outline" size="sm" onClick={() => pdfInputRef.current?.click()} className="gap-1.5 text-xs">
                  <Upload className="w-3.5 h-3.5" /> Upload PDF
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              {pdfFile && pdfInspection ? (
                <div className="p-3.5 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-2 text-xs">
                  <div className="flex items-center gap-2 font-medium text-[#171717]">
                    <FileText className="w-4 h-4 text-[#f97316]" />
                    <span>{pdfFile.name}</span>
                  </div>
                  <div className="flex justify-between text-[11px] font-mono text-[#6b7280]">
                    <span>PDF Version: {pdfInspection.pdfVersion}</span>
                    <span>{(pdfInspection.sizeBytes / 1024).toFixed(1)} KB</span>
                  </div>
                  <div className="flex justify-between text-[11px] font-mono text-[#6b7280]">
                    <span>SHA-256:</span>
                    <span className="text-[#171717]">{pdfInspection.sha256.slice(0, 22)}...</span>
                  </div>
                </div>
              ) : (
                <div className="h-32 rounded-lg border border-dashed border-[#e5e7eb] bg-[#fafafa] flex items-center justify-center text-xs text-[#6b7280]">
                  No PDF uploaded yet
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Author / Organization</label>
                <Input value={author} onChange={(e) => setAuthor(e.target.value)} className="text-xs h-8" />
              </div>
              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Passphrase</label>
                <Input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} className="text-xs h-8 font-mono" />
              </div>
              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Provenance Metadata</label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={3}
                  className="w-full rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-3 font-mono text-xs text-[#171717] focus:outline-none focus:ring-1 focus:ring-[#171717]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button onClick={handleEmbedPdf} disabled={!pdfFile} className="bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs h-9 gap-1.5">
                  <Lock className="w-3.5 h-3.5" /> Stamp PDF
                </Button>
                <Button variant="outline" onClick={handleExtractPdf} disabled={!pdfFile} className="text-xs h-9 gap-1.5">
                  <Unlock className="w-3.5 h-3.5" /> Verify PDF
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">PDF Output &amp; Verification</CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              {pdfError && (
                <div className="p-3 rounded-lg border border-[#f97316] bg-[#fff7ed] text-xs text-[#171717]">
                  {pdfError}
                </div>
              )}
              {watermarkedPdfUrl && (
                <div className="p-4 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-3 text-xs">
                  <p className="font-medium text-[#171717]">Authenticated PDF Ready</p>
                  <p className="text-[#6b7280]">Opens normally in Adobe Acrobat and browsers while preserving the AES-256-GCM provenance tag.</p>
                  <a
                    href={watermarkedPdfUrl}
                    download={watermarkedPdfName}
                    className="inline-flex items-center justify-center w-full h-9 rounded-lg bg-[#171717] hover:bg-[#262626] text-xs font-medium text-[#ffffff] gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Download {watermarkedPdfName}
                  </a>
                </div>
              )}
              {extractedPdf && (
                <div className="p-4 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#6b7280]">Author</span>
                    <span className="font-mono font-medium text-[#171717]">{extractedPdf.author || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6b7280]">Timestamp</span>
                    <span className="font-mono text-[#6b7280]">{extractedPdf.timestamp}</span>
                  </div>
                  <div className="pt-2 border-t border-[#e5e7eb]">
                    <span className="text-[#6b7280] block mb-1">Verified Provenance</span>
                    <pre className="font-mono text-xs text-[#171717] whitespace-pre-wrap">{extractedPdf.message}</pre>
                  </div>
                </div>
              )}
              {!pdfError && !watermarkedPdfUrl && !extractedPdf && (
                <p className="py-12 text-center text-xs text-[#6b7280]">
                  Upload a PDF on the left and click <strong>Stamp PDF</strong> or <strong>Verify PDF</strong>.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <Card>
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Embed Invisible Text Watermark</CardTitle>
              <CardDescription className="text-xs">
                Hides your provenance ID using zero-width Unicode characters.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Visible Document Text</label>
                <textarea
                  value={visibleDocText}
                  onChange={(e) => setVisibleDocText(e.target.value)}
                  rows={3}
                  className="w-full rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-3 text-xs text-[#171717]"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#6b7280] block mb-1">Hidden Ownership Tag</label>
                <Input value={hiddenDocTag} onChange={(e) => setHiddenDocTag(e.target.value)} className="text-xs h-8 font-mono" />
              </div>
              <Button onClick={handleEmbedZw} className="w-full bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs h-9">
                Embed Zero-Width Watermark
              </Button>
              {watermarkedText && (
                <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#6b7280]">Watermarked Output (looks identical)</span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(watermarkedText);
                        setCopiedZw(true);
                        setTimeout(() => setCopiedZw(false), 1500);
                      }}
                      className="text-xs text-[#171717] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedZw ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedZw ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <p className="text-[#171717]">{watermarkedText}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <CardTitle className="text-sm">Extract Hidden Text Tag</CardTitle>
              <CardDescription className="text-xs">
                Paste any suspected text copy to check for hidden provenance.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              <textarea
                value={inspectText}
                onChange={(e) => setInspectText(e.target.value)}
                rows={4}
                placeholder="Paste watermarked text here..."
                className="w-full rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-3 text-xs text-[#171717]"
              />
              <Button variant="outline" onClick={handleExtractZw} className="w-full text-xs h-9">
                Extract Zero-Width Watermark
              </Button>
              {decodedTextTag !== null && (
                <div className="p-3 rounded-lg border border-[#e5e7eb] bg-[#fafafa] text-xs">
                  <span className="text-[#6b7280] block mb-1">Recovered Tag:</span>
                  <span className="font-mono font-semibold text-[#f97316]">{decodedTextTag}</span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
