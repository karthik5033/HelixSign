"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { summarize, type SafetensorsFile } from "@/lib/safetensors";
import type { PerTensorDelta } from "@/lib/modelFingerprint";

interface LayerTableProps {
  file: SafetensorsFile | null;
  perTensorDelta?: Record<string, PerTensorDelta>;
}

export function LayerTable({ file, perTensorDelta }: LayerTableProps) {
  if (!file) return null;
  const rows = summarize(file);

  return (
    <Card className="border-[#e5e7eb] bg-white">
      <CardHeader className="pb-2">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#171717]">
          Safetensors Layer Summary ({rows.length} tensors)
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-[#f9fafb] border-y border-[#e5e7eb] text-[11px] text-[#6b7280]">
            <tr>
              <th className="px-3 py-2 font-medium">Tensor</th>
              <th className="px-3 py-2 font-medium">Dtype</th>
              <th className="px-3 py-2 font-medium">Shape</th>
              <th className="px-3 py-2 font-medium">Params</th>
              <th className="px-3 py-2 font-medium">Touched %</th>
              <th className="px-3 py-2 font-medium">Max |Δw|</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e5e7eb]">
            {rows.map((r) => {
              const delta = perTensorDelta?.[r.name];
              const touchedPct =
                delta && r.params > 0 ? `${((delta.changedWeights / r.params) * 100).toFixed(1)}%` : "—";
              const maxD = delta ? delta.maxAbsDelta.toFixed(6) : "—";
              return (
                <tr key={r.name} className="hover:bg-[#f9fafb]">
                  <td className="px-3 py-2 font-mono font-medium text-[#171717]">{r.name}</td>
                  <td className="px-3 py-2 font-mono text-[#6b7280]">
                    {r.dtype}
                    {!r.supported && " (unsupported)"}
                  </td>
                  <td className="px-3 py-2 font-mono text-[#6b7280]">[{r.shape.join(", ")}]</td>
                  <td className="px-3 py-2 font-mono text-[#171717]">{r.params.toLocaleString()}</td>
                  <td className="px-3 py-2 font-mono text-[#171717]">{touchedPct}</td>
                  <td className="px-3 py-2 font-mono text-[#f97316]">{maxD}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
