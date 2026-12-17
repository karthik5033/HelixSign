"use client";

import React from "react";
import Link from "next/link";
import {
  Dna,
  Image as ImageIcon,
  ArrowRight,
  Volume2,
  FileText,
  Clock,
  Video,
  Box,
  Cpu,
  FlaskConical,
} from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default function ProductsPage() {
  return (
    <div className="min-h-screen bg-[#ffffff] text-[#171717] flex flex-col font-sans">
      <header className="w-full border-b border-[#e5e7eb] bg-[#ffffff]">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <AppLogo size="md" />
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/docs" className="text-xs font-medium text-[#6b7280] hover:text-[#171717]">
              Docs
            </Link>
            <Link href="/login" className="text-xs font-medium text-[#6b7280] hover:text-[#171717]">
              Switch Account
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto w-full px-6 py-12 space-y-10">
        <div className="space-y-2 border-b border-[#e5e7eb] pb-6">
          <p className="text-xs font-medium text-[#f97316]">HelixSign Product Suite</p>
          <h1 className="text-3xl font-semibold tracking-tight text-[#171717]">
            Explore Our Watermarking &amp; Steganography Products
          </h1>
          <p className="text-sm text-[#6b7280] max-w-2xl">
            Choose a workspace below to embed cryptographic ownership watermarks into DNA sequences, 3D protein/CAD structures, AI model weights, or media files.
          </p>
        </div>

        {/* Two Active Products */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Product 1: DNA Sequence Watermarking */}
          <Card className="flex flex-col justify-between bg-[#ffffff]">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg border border-[#e5e7eb] bg-[#fafafa] flex items-center justify-center">
                  <Dna className="w-5 h-5 text-[#f97316]" strokeWidth={1.5} />
                </div>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#fafafa] text-[#171717] border border-[#e5e7eb]">
                  Available
                </span>
              </div>
              <CardTitle className="text-lg pt-3">DNA Sequence Watermarking</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Hide error-corrected ownership IDs inside synonymous codons of synthetic genes while keeping the translated protein 100% identical.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <ul className="text-xs text-[#6b7280] space-y-1.5">
                <li>• 100% protein identity &amp; host codon adaptation check</li>
                <li>• Reed-Solomon RS(16,8) over GF(256) with keyed HKDF carrier selection</li>
                <li>• Distribution-preserving embedder (DPE) + informed-warden benchmarks</li>
              </ul>
              <Link href="/stamp" className="block pt-1">
                <Button className="w-full bg-[#171717] hover:bg-[#262626] text-[#ffffff] text-xs h-9 gap-2">
                  Open DNA Watermarking Studio
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Product 2: Image & File Steganography */}
          <Card className="flex flex-col justify-between bg-[#ffffff]">
            <CardHeader className="pb-3 border-b border-[#e5e7eb]">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg border border-[#e5e7eb] bg-[#fafafa] flex items-center justify-center">
                  <ImageIcon className="w-5 h-5 text-[#171717]" strokeWidth={1.5} />
                </div>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#fafafa] text-[#171717] border border-[#e5e7eb]">
                  Available
                </span>
              </div>
              <CardTitle className="text-lg pt-3">Image &amp; File Steganography</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Embed hidden ownership messages or secret files inside PNG/JPEG images using lossless pixel-level LSB encoding, and extract them anytime.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <ul className="text-xs text-[#6b7280] space-y-1.5">
                <li>• Imperceptible pixel-level Least Significant Bit (LSB) embedding</li>
                <li>• Supports secret text payloads and embedded file attachments</li>
                <li>• Instant client-side extraction &amp; lossless PNG export</li>
              </ul>
              <Link href="/image-stego" className="block pt-1">
                <Button variant="outline" className="w-full text-xs h-9 gap-2 border-[#171717] text-[#171717] hover:bg-[#fafafa]">
                  Open Image &amp; File Studio
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Beta Products Section */}
        <div className="pt-4 border-t border-[#e5e7eb] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#171717]">New Products (Beta)</h2>
            <span className="text-[11px] font-mono text-[#6b7280]">More formats coming soon</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="flex flex-col justify-between bg-[#ffffff]">
              <CardHeader className="pb-3 border-b border-[#e5e7eb]">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-lg border border-[#e5e7eb] bg-[#fafafa] flex items-center justify-center">
                    <Volume2 className="w-5 h-5 text-[#171717]" strokeWidth={1.5} />
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#f4f4f5] text-[#6b7280] border border-[#e5e7eb]">
                    Beta
                  </span>
                </div>
                <CardTitle className="text-base pt-3">Audio &amp; Voice Watermarking</CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  Embed inaudible AES-256-GCM ownership tags into 16-bit PCM audio samples (SNR &gt; 90 dB) with instant WAV playback &amp; extraction.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <Link href="/audio-stego">
                  <Button variant="outline" className="w-full text-xs h-9 gap-2 whitespace-nowrap shrink-0">
                    Open Audio Studio (Beta)
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                  </Button>
                </Link>
              </CardContent>
            </Card>

            <Card className="flex flex-col justify-between bg-[#ffffff]">
              <CardHeader className="pb-3 border-b border-[#e5e7eb]">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-lg border border-[#e5e7eb] bg-[#fafafa] flex items-center justify-center">
                    <FileText className="w-5 h-5 text-[#171717]" strokeWidth={1.5} />
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#f4f4f5] text-[#6b7280] border border-[#e5e7eb]">
                    Beta
                  </span>
                </div>
                <CardTitle className="text-base pt-3">Document &amp; PDF Provenance</CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  Stamp PDF documents with authenticated AES-256-GCM provenance or hide invisible zero-width Unicode tags inside lab reports.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <Link href="/pdf-stego">
                  <Button variant="outline" className="w-full text-xs h-9 gap-2 whitespace-nowrap shrink-0">
                    Open PDF &amp; Doc Studio (Beta)
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                  </Button>
                </Link>
              </CardContent>
            </Card>

            <Card className="flex flex-col justify-between bg-[#ffffff]">
              <CardHeader className="pb-3 border-b border-[#e5e7eb]">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-lg border border-[#e5e7eb] bg-[#fafafa] flex items-center justify-center">
                    <Box className="w-5 h-5 text-[#171717]" strokeWidth={1.5} />
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#fff7ed] text-[#ea580c] border border-[#fed7aa]">
                    Live
                  </span>
                </div>
                <CardTitle className="text-base pt-3">3D Mesh &amp; Protein PDB Provenance</CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  Imperceptible coordinate-level QIM watermarking for PDB/mmCIF protein structures and OBJ/STL 3D meshes with Kabsch alignment.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <Link href="/mesh-stego">
                  <Button variant="outline" className="w-full text-xs h-9 gap-2 whitespace-nowrap shrink-0">
                    Open 3D Structure Studio
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                  </Button>
                </Link>
              </CardContent>
            </Card>

            <Card className="flex flex-col justify-between bg-[#ffffff]">
              <CardHeader className="pb-3 border-b border-[#e5e7eb]">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-lg border border-[#e5e7eb] bg-[#fafafa] flex items-center justify-center">
                    <Cpu className="w-5 h-5 text-[#171717]" strokeWidth={1.5} />
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#fff7ed] text-[#ea580c] border border-[#fed7aa]">
                    Live
                  </span>
                </div>
                <CardTitle className="text-base pt-3">AI Model Weights Fingerprinting</CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  Spread-spectrum cryptographic ownership signatures for .safetensors checkpoints with in-browser inference &amp; attack evaluation.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <Link href="/model-fingerprint">
                  <Button variant="outline" className="w-full text-xs h-9 gap-2 whitespace-nowrap shrink-0">
                    Open Model Fingerprint Studio
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Coming Soon Section */}
        <div className="pt-4 border-t border-[#e5e7eb] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#f97316]" strokeWidth={1.75} />
              <h2 className="text-base font-semibold text-[#171717]">New Products Coming Soon</h2>
            </div>
            <span className="text-[11px] font-mono text-[#6b7280]">Roadmap · Q3–Q4</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-[#e5e7eb] bg-[#fafafa] flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg border border-[#e5e7eb] bg-[#ffffff] flex items-center justify-center shrink-0">
                  <Video className="w-4 h-4 text-[#6b7280]" strokeWidth={1.5} />
                </div>
                <div>
                  <p className="text-sm font-medium text-[#171717]">Video Stream Watermarking</p>
                  <p className="text-xs text-[#6b7280] mt-1 leading-relaxed">
                    Frame-resilient temporal watermarking for MP4/H.264 lab recordings and microscopy captures.
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#ffffff] text-[#6b7280] border border-[#e5e7eb] whitespace-nowrap shrink-0">
                Coming Soon
              </span>
            </div>

            <div className="p-4 rounded-xl border border-[#e5e7eb] bg-[#fafafa] flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg border border-[#e5e7eb] bg-[#ffffff] flex items-center justify-center shrink-0">
                  <FlaskConical className="w-4 h-4 text-[#6b7280]" strokeWidth={1.5} />
                </div>
                <div>
                  <p className="text-sm font-medium text-[#171717]">CRISPR &amp; RNA Construct Tagging</p>
                  <p className="text-xs text-[#6b7280] mt-1 leading-relaxed">
                    Non-coding UTR and guide-RNA provenance barcoding with secondary-structure preservation.
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#ffffff] text-[#6b7280] border border-[#e5e7eb] whitespace-nowrap shrink-0">
                Coming Soon
              </span>
            </div>

          </div>
        </div>
      </main>
    </div>
  );
}
