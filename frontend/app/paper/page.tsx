import type { Metadata } from "next";
import Link from "next/link";
import { Download, ExternalLink, FileText } from "lucide-react";
import { AppLogo } from "@/components/ui/AppLogo";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "IEEE Paper · HelixSign",
  description:
    "Distribution-Preserving Synonymous DNA Watermarking Under Kerckhoffs Informed-Warden Steganalysis (IEEEtran manuscript).",
};

export default function PaperPage() {
  return (
    <div className="min-h-screen bg-[#ffffff] text-[#171717] flex flex-col font-sans">
      <header className="sticky top-0 z-30 w-full border-b border-[#e5e7eb] bg-[#ffffff]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="flex items-center gap-2 shrink-0">
              <AppLogo size="md" />
            </Link>
            <span className="text-[#d4d4d8]">|</span>
            <span className="text-xs font-mono uppercase tracking-wider text-[#171717] bg-[#fafafa] border border-[#e5e7eb] px-2 py-0.5 rounded-md">
              IEEE Paper
            </span>
          </div>

          <nav className="flex items-center gap-4 text-xs font-medium text-[#6b7280]">
            <Link href="/research" className="hidden sm:inline hover:text-[#171717] transition-colors">
              Research
            </Link>
            <Link href="/benchmark" className="hidden sm:inline hover:text-[#171717] transition-colors">
              Benchmark
            </Link>
            <Link href="/docs" className="hidden sm:inline hover:text-[#171717] transition-colors">
              Docs
            </Link>
            <a
              href="/paper/HelixSign_paper.pdf"
              target="_blank"
              rel="noreferrer"
              className="hidden md:inline-flex items-center gap-1 hover:text-[#171717] transition-colors"
            >
              Open PDF
              <ExternalLink className="w-3 h-3" />
            </a>
            <a href="/paper/HelixSign_paper.pdf" download="HelixSign_paper.pdf">
              <Button size="sm" className="h-8 text-xs gap-1.5 bg-[#171717] hover:bg-[#262626] text-white">
                <Download className="w-3.5 h-3.5" />
                Download PDF
              </Button>
            </a>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#e5e7eb] bg-[#fafafa] px-4 py-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white border border-[#e5e7eb] flex items-center justify-center shrink-0 mt-0.5">
              <FileText className="w-4 h-4 text-[#f97316]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-semibold text-[#171717] leading-snug">
                Distribution-Preserving Synonymous DNA Watermarking Under Kerckhoffs Informed-Warden Steganalysis
              </h1>
              <p className="text-xs font-mono text-[#6b7280] mt-0.5">
                IEEEtran Manuscript · E. coli K-12 MG1655 (4,290 CDS) · Informed-Warden Benchmark
              </p>
            </div>
          </div>
          <Link
            href="/research"
            className="text-xs font-medium text-[#c2410c] hover:underline shrink-0"
          >
            View 8-Phase Interactive Timeline →
          </Link>
        </div>

        <div className="flex-1 min-h-[calc(100vh-13rem)] rounded-xl border border-[#e5e7eb] overflow-hidden bg-[#f4f4f5]">
          <iframe
            src="/paper/HelixSign_paper.pdf"
            title="HelixSign IEEE Paper PDF"
            className="w-full h-[calc(100vh-13rem)] border-0"
          />
        </div>
      </main>
    </div>
  );
}
