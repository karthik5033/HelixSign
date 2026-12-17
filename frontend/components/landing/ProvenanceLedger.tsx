"use client";

/**
 * ProvenanceLedger — an append-only registry view that fills itself, forever.
 *
 * Each row is a real stamp: the construct is run through lib/wobbleStamp.ts, the
 * sequence hash is a real SHA-256 of the stamped bases, and the owner/project/
 * batch codes are the ones packed into the 64-bit payload. Rows append one at a
 * time and the oldest scroll off, so the ledger never stops moving.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Database, Fingerprint, ShieldCheck } from "lucide-react";

import { BENCHMARK_PRESETS } from "@/lib/codonMetrics";
import { runStamp, sha256, toHex, codonsOf } from "@/lib/wobbleStamp";

const PASSPHRASE = "helixsign-landing-demo";
const VISIBLE = 5;
const APPEND_MS = 2400;

/** Owners cycled through so each ledger row carries a different payload. */
const OWNERS = [
  { name: "ApexBio", project: "RBS-07", batch: "B-2231", ownerCode: 0x1a2b, projectCode: 0x0042, batchCode: 0x07e3 },
  { name: "Twist", project: "CDS-12", batch: "B-0518", ownerCode: 0x2f10, projectCode: 0x00c7, batchCode: 0x0202 },
  { name: "Amyris", project: "TRP-03", batch: "B-9004", ownerCode: 0x51aa, projectCode: 0x0311, batchCode: 0x2334 },
];

interface Entry {
  key: number;
  gene: string;
  name: string;
  owner: string;
  project: string;
  batch: string;
  bp: number;
  carriers: number;
  tiles: number;
  hash: string;
  payload: string;
  identical: boolean;
}

function buildEntry(n: number): Entry {
  const preset = BENCHMARK_PRESETS[n % BENCHMARK_PRESETS.length];
  const owner = OWNERS[n % OWNERS.length];
  const run = runStamp(preset.sequence, owner, PASSPHRASE);
  return {
    key: n,
    gene: preset.gene,
    name: preset.name.replace(/\s*\([^)]*\)\s*$/, ""),
    owner: owner.name,
    project: owner.project,
    batch: owner.batch,
    bp: run.wildtype.length,
    carriers: run.layout.eligibleCodons,
    tiles: run.layout.tiles,
    // the registry keys stamps by the SHA-256 of the stamped sequence
    hash: toHex(sha256(new TextEncoder().encode(run.stamped))).slice(0, 16),
    payload: toHex(run.payload),
    identical: run.proteinIdentical,
  };
}

export function ProvenanceLedger() {
  const [count, setCount] = useState(VISIBLE);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    timer.current = setTimeout(() => setCount((c) => c + 1), APPEND_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [count]);

  /* The newest VISIBLE entries, newest first. Entries are pure functions of n. */
  const entries = useMemo(
    () => Array.from({ length: VISIBLE }, (_, i) => buildEntry(count - 1 - i)).filter((e) => e.key >= 0),
    [count],
  );

  const totals = useMemo(() => {
    const all = BENCHMARK_PRESETS.map((p) => runStamp(p.sequence, OWNERS[0], PASSPHRASE));
    return {
      constructs: all.length,
      codons: all.reduce((s, r) => s + codonsOf(r.wildtype).length, 0),
      carriers: all.reduce((s, r) => s + r.layout.eligibleCodons, 0),
      allIdentical: all.every((r) => r.proteinIdentical),
    };
  }, []);

  return (
    <div className="mx-auto mt-12 w-full max-w-6xl text-left">
      {/* Totals across the bundled constructs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Constructs on file" value={totals.constructs.toLocaleString()} />
        <Stat label="Codons covered" value={totals.codons.toLocaleString()} />
        <Stat label="Keyed carrier sites" value={totals.carriers.toLocaleString()} />
        <Stat
          label="Protein identity"
          value={totals.allIdentical ? "100% on all" : "see run"}
          good={totals.allIdentical}
        />
      </div>

      <div className="mt-6 overflow-hidden rounded-2xl border border-[#e5e7eb] bg-[#fafafa]">
        <div className="flex items-center justify-between border-b border-[#e5e7eb] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#e5e7eb] bg-white">
              <Database className="h-3.5 w-3.5 text-[#171717]" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#171717]">Provenance ledger</div>
              <div className="font-mono text-[10px] text-[#a1a1aa]">append-only · keyed by SHA-256 of the stamped sequence</div>
            </div>
          </div>
          <span className="flex items-center gap-1.5 font-mono text-[10px] text-[#6b7280]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#2b8a3e]" />
            {count.toLocaleString()} stamped
          </span>
        </div>

        {/* Column heads */}
        <div className="hidden grid-cols-[1.6fr_1fr_1fr_0.9fr] gap-4 border-b border-[#e5e7eb] px-5 py-2 font-mono text-[10px] uppercase tracking-wider text-[#a1a1aa] sm:grid">
          <span>Construct</span>
          <span>Owner / project / batch</span>
          <span>Payload · sequence hash</span>
          <span className="text-right">Carriers</span>
        </div>

        <div className="divide-y divide-[#f1f1f3]">
          {entries.map((e, i) => (
            <div
              key={e.key}
              className={`grid grid-cols-1 gap-2 px-5 py-3 sm:grid-cols-[1.6fr_1fr_1fr_0.9fr] sm:gap-4 ${
                i === 0 ? "hs-row bg-white" : ""
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Fingerprint className={`h-3.5 w-3.5 shrink-0 ${i === 0 ? "text-[#f97316]" : "text-[#d4d4d8]"}`} />
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-[#171717]">{e.name}</div>
                  <div className="font-mono text-[10px] text-[#a1a1aa]">
                    {e.gene} · {e.bp.toLocaleString()} bp · {e.tiles} {e.tiles === 1 ? "tile" : "tiles"}
                  </div>
                </div>
              </div>

              <div className="min-w-0 font-mono text-[11px] text-[#52525b]">
                <div className="truncate text-[#171717]">{e.owner}</div>
                <div className="truncate text-[10px] text-[#a1a1aa]">
                  {e.project} / {e.batch}
                </div>
              </div>

              <div className="min-w-0 font-mono text-[11px]">
                <div className="truncate text-[#52525b]">{e.payload}</div>
                <div className="truncate text-[10px] text-[#a1a1aa]">{e.hash}…</div>
              </div>

              <div className="flex items-center justify-between sm:justify-end sm:gap-2">
                <span className="font-mono text-xs text-[#171717]">{e.carriers.toLocaleString()}</span>
                {e.identical && <ShieldCheck className="h-3.5 w-3.5 text-[#2b8a3e]" />}
              </div>
            </div>
          ))}
        </div>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-[#a1a1aa]">
        Rows are generated in your browser from the bundled reference constructs, cycling owner codes, so the ledger
        shows the shape of real records rather than a recording. The payload is the packed 64-bit
        owner/project/batch plus truncated HMAC; the hash is SHA-256 over the stamped bases, which is the key the
        registry stores.
      </p>

      <style>{`
        .hs-row { animation: hs-row-in 420ms cubic-bezier(.2,.8,.2,1) both; }
        @keyframes hs-row-in {
          from { opacity: 0; transform: translateY(-10px); background: #fff7ed; }
          to { opacity: 1; transform: none; }
        }
        @media (prefers-reduced-motion: reduce) { .hs-row { animation: none; } }
      `}</style>
    </div>
  );
}

function Stat({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return (
    <div className="rounded-xl border border-[#e5e7eb] bg-white px-4 py-3">
      <div className="font-mono text-[10px] uppercase tracking-wider text-[#a1a1aa]">{label}</div>
      <div className={`mt-1 text-lg font-semibold ${good ? "text-[#2b8a3e]" : "text-[#171717]"}`}>{value}</div>
    </div>
  );
}
