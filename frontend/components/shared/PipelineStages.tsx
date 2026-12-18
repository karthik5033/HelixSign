"use client";

import React from "react";
import { Check, Loader2, Circle, AlertTriangle } from "lucide-react";

export interface PipelineStage {
  /** Stable key, also used as the step label when `label` is absent. */
  key: string;
  label: string;
  /** What this step does, shown while it is idle or running. */
  hint: string;
  /** The real figure this step produced, filled in when it completes. */
  result?: string;
}

export type PipelineState = "idle" | "running" | "done" | "error";

interface PipelineStagesProps {
  stages: PipelineStage[];
  /** Index of the step currently running; stages before it are complete. */
  activeIndex: number;
  state: PipelineState;
  error?: string | null;
  className?: string;
}

/**
 * A readout of a real pipeline run: each step lights up when the code that does
 * that step starts, and shows the figure it produced when it returns. Nothing
 * here is on a timer — the caller advances it from the actual await points.
 */
export function PipelineStages({
  stages,
  activeIndex,
  state,
  error,
  className = "",
}: PipelineStagesProps) {
  return (
    <ol className={`space-y-0 ${className}`} aria-live="polite">
      {stages.map((stage, i) => {
        const isDone = state === "done" || i < activeIndex;
        const isRunning = state === "running" && i === activeIndex;
        const isFailed = state === "error" && i === activeIndex;
        const isLast = i === stages.length - 1;

        return (
          <li key={stage.key} className="flex gap-3">
            {/* Rail */}
            <div className="flex flex-col items-center">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                  isFailed
                    ? "border-red-300 bg-red-50 text-red-600"
                    : isDone
                      ? "border-[#f97316] bg-[#f97316] text-white"
                      : isRunning
                        ? "border-[#f97316] bg-[#fff7ed] text-[#ea580c]"
                        : "border-[#e5e7eb] bg-white text-[#d4d4d8]"
                }`}
              >
                {isFailed ? (
                  <AlertTriangle className="h-3 w-3" />
                ) : isDone ? (
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                ) : isRunning ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Circle className="h-2 w-2 fill-current" />
                )}
              </span>
              {!isLast && (
                <span
                  className={`w-px flex-1 min-h-6 ${isDone ? "bg-[#f97316]" : "bg-[#e5e7eb]"}`}
                />
              )}
            </div>

            {/* Body */}
            <div className={`min-w-0 flex-1 pb-4 ${isLast ? "pb-0" : ""}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span
                  className={`text-xs font-medium ${
                    isDone || isRunning ? "text-[#171717]" : "text-[#9ca3af]"
                  }`}
                >
                  {stage.label}
                </span>
                {isDone && stage.result && (
                  <span className="font-mono text-[11px] text-[#ea580c]">{stage.result}</span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] leading-4 text-[#6b7280]">
                {isFailed ? (error ?? "Step failed.") : stage.hint}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
