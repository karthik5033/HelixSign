"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { TopHeader } from "@/components/layout/TopHeader";

const routeTitles: Record<string, string> = {
  "/stamp": "Watermark Coding Sequence",
  "/verify": "Verify & Forensic Trace",
  "/stealth": "Stealth Evaluation",
  "/stress": "Sequencing Noise & Attack Testing",
  "/registry": "Watermark Registry",
  "/benchmark": "Steganalysis benchmark",
  "/stego-simulation": "How Stealth Works",
  "/settings": "Host Organism & API Settings",
  "/architecture": "System Architecture",
  "/docs": "Documentation",
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const mainRef = useRef<HTMLElement>(null);
  const [isNavigating, setIsNavigating] = useState(false);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    const pageTitle = routeTitles[pathname] || "HelixSign";
    document.title = `${pageTitle} | HelixSign`;
    setIsNavigating(true);
    const timer = setTimeout(() => setIsNavigating(false), 150);
    return () => clearTimeout(timer);
  }, [pathname]);

  return (
    <div className="flex h-screen overflow-hidden bg-[#ffffff]">
      <div className="h-full flex z-30 relative shrink-0">
        <AppSidebar />
      </div>

      <div className="flex flex-1 flex-col min-w-0 overflow-hidden relative">
        <TopHeader />
        <main
          ref={mainRef}
          className="flex-1 flex flex-col relative overflow-y-auto bg-[#ffffff]"
        >
          {isNavigating && (
            <div className="absolute top-0 left-0 right-0 z-40 h-[1px] bg-[#f97316]" />
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
