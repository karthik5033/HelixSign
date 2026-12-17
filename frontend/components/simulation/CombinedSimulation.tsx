"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, Dna, FileCode2 } from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";
import { HelixSimulation } from "./HelixSimulation";
import { NaturalDnaSimulation } from "@/components/dna-simulation/NaturalDnaSimulation";
import { StampSimulation } from "@/components/landing/StampSimulation";

export type SimTab = "watermark" | "codon-channel" | "file-to-dna";

const VALID_TABS: SimTab[] = ["watermark", "codon-channel", "file-to-dna"];

function parseTabFromUrl(): SimTab | null {
  if (typeof window === "undefined") return null;
  const mode = new URLSearchParams(window.location.search).get("mode");
  const hash = window.location.hash.replace("#", "");
  const candidate = mode || hash;
  return VALID_TABS.includes(candidate as SimTab) ? (candidate as SimTab) : null;
}

export function CombinedSimulation({ initialTab = "watermark" }: { initialTab?: SimTab }) {
  const [tab, setTab] = useState<SimTab>(initialTab);

  useEffect(() => {
    const sync = () => {
      const parsed = parseTabFromUrl();
      if (parsed) setTab(parsed);
    };
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);

  const selectTab = (next: SimTab) => {
    setTab(next);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `/simulation?mode=${next}`);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-white text-[#171717]">
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#ececec] px-4 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 rounded-md select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f97316]"
        >
          <AppLogo size="md" showText={false} />
          <span className="font-semibold tracking-[-0.03em] text-[17px] leading-none">HelixSign</span>
        </Link>

        <div className="inline-flex flex-wrap items-center rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-0.5">
          <button
            id="sim-tab-watermark"
            type="button"
            onClick={() => selectTab("watermark")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === "watermark"
                ? "bg-white text-[#171717] shadow-xs border border-[#e5e7eb]"
                : "text-[#6b7280] hover:text-[#171717]"
            }`}
          >
            <Dna className="w-3.5 h-3.5 text-[#f97316]" />
            Gene Watermarking
          </button>
          <button
            id="sim-tab-codon-channel"
            type="button"
            onClick={() => selectTab("codon-channel")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === "codon-channel"
                ? "bg-white text-[#171717] shadow-xs border border-[#e5e7eb]"
                : "text-[#6b7280] hover:text-[#171717]"
            }`}
          >
            <Activity className="w-3.5 h-3.5 text-[#f97316]" />
            3D Helix &amp; Channel
          </button>
          <button
            id="sim-tab-file-to-dna"
            type="button"
            onClick={() => selectTab("file-to-dna")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === "file-to-dna"
                ? "bg-white text-[#171717] shadow-xs border border-[#e5e7eb]"
                : "text-[#6b7280] hover:text-[#171717]"
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5 text-[#f97316]" />
            File to Natural DNA
          </button>
        </div>

        <nav className="hidden sm:flex items-center gap-5 text-[14px] font-medium text-[#6b7280]">
          <Link href="/architecture" className="hover:text-[#171717] transition-colors">
            Architecture
          </Link>
          <Link href="/research" className="hover:text-[#171717] transition-colors">
            Research
          </Link>
          <Link href="/docs" className="hover:text-[#171717] transition-colors">
            Docs
          </Link>
        </nav>
      </header>

      <div id={tab} className="flex-1 p-3 sm:p-5 max-w-[1440px] w-full mx-auto">
        {tab === "watermark" ? (
          <HelixSimulation variant="embedded" />
        ) : tab === "codon-channel" ? (
          <StampSimulation />
        ) : (
          <NaturalDnaSimulation embedded />
        )}
      </div>
    </div>
  );
}
