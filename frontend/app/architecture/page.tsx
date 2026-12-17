"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Dna } from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";
import { Button } from "@/components/ui/button";
import { FlowCanvas } from "@/components/architecture/FlowCanvas";

export default function ArchitecturePage() {
  return (
    <div className="min-h-screen bg-[#ffffff] text-[#171717] flex flex-col font-sans">
      <header className="sticky top-0 z-30 w-full border-b border-[#e5e7eb] bg-[#ffffff]">
        <div className="max-w-[1720px] mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <AppLogo size="md" />
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/benchmark" className="text-xs font-medium text-[#6b7280] hover:text-[#171717]">
              Benchmark
            </Link>
            <Link href="/docs" className="text-xs font-medium text-[#6b7280] hover:text-[#171717]">
              Docs
            </Link>
            <Link href="/stamp">
              <Button size="sm" className="h-8 text-xs gap-1.5">
                <Dna className="w-3.5 h-3.5" strokeWidth={1.5} />
                Open Workspace
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-[1720px] mx-auto w-full px-6 py-10 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#f97316]">System architecture</p>
            <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">How a request moves through HelixSign</h1>
            <p className="text-sm text-[#6b7280] max-w-2xl">
              Six layers, from the browser to SQLite. Pick a request type, press Run, and follow what travels on each hop.
            </p>
          </div>
          <Link href="/stamp">
            <Button variant="outline" className="gap-2 text-xs">
              Try a stamp <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </Link>
        </div>

        <FlowCanvas />
      </main>
    </div>
  );
}
