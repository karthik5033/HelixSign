"use client";

import React, { useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import {
  Search,
  Layers,
  BookOpen,
  ChevronRight,
  Dna,
  BarChart3,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import dynamic from "next/dynamic";

const CommandPalette = dynamic(
  () => import("./CommandPalette").then((mod) => mod.CommandPalette),
  { ssr: false }
);

export function TopHeader() {
  const pathname = usePathname();
  const [isCommandOpen, setIsCommandOpen] = useState(false);

  const getPageTitle = () => {
    if (pathname.includes("/image-stego")) return "Image & File Steganography";
    if (pathname.includes("/audio-stego")) return "Audio & Voice Watermarking (Beta)";
    if (pathname.includes("/pdf-stego")) return "Document & PDF Provenance (Beta)";
    if (pathname.includes("/stamp")) return "Watermark Coding Sequence";
    if (pathname.includes("/verify")) return "Verify & Forensic Trace";
    if (pathname.includes("/stealth")) return "Stealth Evaluation";
    if (pathname.includes("/stress")) return "Sequencing Noise & Attack Testing";
    if (pathname.includes("/registry")) return "Watermark Registry & Reference Genes";
    if (pathname.includes("/benchmark")) return "Steganalysis Benchmark";
    if (pathname.includes("/settings")) return "Host Organism & API Settings";
    if (pathname.includes("/architecture")) return "Architecture";
    if (pathname.includes("/docs")) return "Documentation";
    return "HelixSign";
  };

  return (
    <>
      <header className="flex h-14 w-full items-center justify-between border-b border-[#e5e7eb] bg-[#ffffff] px-6 sticky top-0 z-20">
        {/* Left: Breadcrumb */}
        <div className="flex items-center gap-2 text-sm min-w-0">
          <Link
            href="/stamp"
            className="text-[#6b7280] hover:text-[#171717] transition-colors duration-150 font-medium shrink-0"
          >
            Workspace
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-[#9ca3af] shrink-0" strokeWidth={1.5} />
          <h1 className="text-sm font-semibold text-[#171717] tracking-tight truncate">
            {getPageTitle()}
          </h1>
        </div>

        {/* Center: Search */}
        <div className="hidden md:flex items-center max-w-sm w-full mx-6">
          <button
            onClick={() => setIsCommandOpen(true)}
            className="flex h-8 w-full items-center justify-between rounded-lg border border-[#e5e7eb] bg-[#fafafa] px-3 text-xs text-[#6b7280] hover:bg-[#f4f4f5] transition-colors duration-150 cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5 text-[#9ca3af]" strokeWidth={1.5} />
              <span>Search sequences, endpoints, docs...</span>
            </div>
            <kbd className="pointer-events-none hidden sm:inline-flex h-4 select-none items-center gap-0.5 rounded border border-[#e5e7eb] bg-[#ffffff] px-1.5 font-mono text-[10px] font-medium text-[#6b7280]">
              ⌘K
            </kbd>
          </button>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <Link href="/stamp">
            <Button
              size="sm"
              className="bg-[#171717] hover:bg-[#262626] text-[#ffffff] font-medium text-xs gap-1.5 h-8 px-3 rounded-lg cursor-pointer"
            >
              <Dna className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Stamp Sequence</span>
            </Button>
          </Link>
          <Link
            href="/benchmark"
            className="text-xs text-[#6b7280] hover:text-[#171717] px-2.5 py-1.5 rounded-lg hover:bg-[#f4f4f5] transition-colors duration-150 flex items-center gap-1.5 font-medium"
          >
            <BarChart3 className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden sm:inline">Benchmark</span>
          </Link>
          <Link
            href="/architecture"
            className="text-xs text-[#6b7280] hover:text-[#171717] px-2.5 py-1.5 rounded-lg hover:bg-[#f4f4f5] transition-colors duration-150 flex items-center gap-1.5 font-medium"
          >
            <Layers className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden sm:inline">Architecture</span>
          </Link>
          <Link
            href="/docs"
            className="text-xs text-[#6b7280] hover:text-[#171717] px-2.5 py-1.5 rounded-lg hover:bg-[#f4f4f5] transition-colors duration-150 flex items-center gap-1.5 font-medium"
          >
            <BookOpen className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden sm:inline">Docs</span>
          </Link>
        </div>
      </header>

      <CommandPalette isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />
    </>
  );
}
