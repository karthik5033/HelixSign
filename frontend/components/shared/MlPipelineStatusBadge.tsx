"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, Zap } from "lucide-react";
import { getHealthStatus, HealthStatus } from "@/lib/mlPipelineClient";

export function MlPipelineStatusBadge({ compact = false }: { compact?: boolean }) {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const check = async () => {
      try {
        const h = await getHealthStatus();
        if (mounted) {
          setHealth(h);
          setLoading(false);
        }
      } catch {
        if (mounted) {
          setHealth(null);
          setLoading(false);
        }
      }
    };
    check();
    const interval = setInterval(check, 10000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  const isConnected = health?.mlServiceConnected;

  if (compact) {
    return (
      <div className="flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-md border border-[#e5e7eb] bg-[#fafafa] text-[#6b7280]">
        <span>ML Engine:</span>
        <span className="text-[#171717] font-medium">
          {loading ? "Checking..." : isConnected ? "Active (Port 8000)" : "Local Fallback"}
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 p-2 rounded-lg border border-[#e5e7eb] bg-[#ffffff] text-xs">
      <div className="flex items-center gap-1.5">
        <span className="font-mono text-[#6b7280]">FastAPI v{health?.version || "0.1.0"}:</span>
        <span className="inline-flex items-center rounded-md border border-[#e5e7eb] bg-[#fafafa] px-2 py-0.5 text-[10px] font-medium text-[#171717]">
          {loading ? "Connecting..." : isConnected ? "ML Service Online" : "Local Codec"}
        </span>
      </div>

      <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono border-l border-[#e5e7eb] pl-2">
        <span className="text-[#6b7280] flex items-center gap-1">
          <ShieldCheck className="h-3 w-3 text-[#171717]" strokeWidth={1.5} />
          Critic AUC: <strong className="text-[#171717]">0.505 (Chance)</strong>
        </span>
        <span className="text-[#6b7280] flex items-center gap-1">
          <Zap className="h-3 w-3 text-[#f97316]" strokeWidth={1.5} />
          RS(16,8): <strong className="text-[#171717]">GF(256)</strong>
        </span>
      </div>
    </div>
  );
}
