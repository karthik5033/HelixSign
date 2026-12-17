import React from "react";
import {
  CORAL,
  FAINT,
  INK,
  MUTED,
  RULE,
  type ArmRow,
  type FrontierPoint,
  type Series,
  type TraceNode,
  type WardenRow,
} from "@/lib/researchJourney";

/* ------------------------------------------------------------------ frame */

const W = 720;

function Frame({
  height,
  children,
  label,
}: {
  height: number;
  children: React.ReactNode;
  label: string;
}) {
  return (
    <div>
      <div
        tabIndex={0}
        className="overflow-x-auto rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f97316]"
      >
        <svg
          viewBox={`0 0 ${W} ${height}`}
          className="w-full min-w-[560px] h-auto"
          role="img"
          aria-label={label}
        >
          {children}
        </svg>
      </div>
      <p className="mt-2 text-[11px] font-mono text-[#6b7280] sm:hidden">
        Chart scrolls sideways →
      </p>
    </div>
  );
}

function YGrid({
  top,
  bottom,
  left,
  right,
  max,
  unit = "%",
  steps = 4,
}: {
  top: number;
  bottom: number;
  left: number;
  right: number;
  max: number;
  unit?: string;
  steps?: number;
}) {
  const rows = Array.from({ length: steps + 1 }, (_, i) => (max / steps) * i);
  return (
    <g>
      {rows.map((v) => {
        const y = bottom - ((bottom - top) * v) / max;
        return (
          <g key={v}>
            <line x1={left} y1={y} x2={right} y2={y} stroke={RULE} strokeWidth="1" />
            <text
              x={left - 10}
              y={y + 4}
              textAnchor="end"
              className="font-mono"
              fontSize="12"
              fill={MUTED}
            >
              {Number.isInteger(v) ? v : v.toFixed(1)}
              {unit}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/* ------------------------------------------------------------ journey trace */

export function TraceChart({
  nodes,
  activePhase,
  onSelectPhase,
}: {
  nodes: TraceNode[];
  activePhase?: string;
  onSelectPhase?: (phase: string) => void;
}) {
  const height = 264;
  const top = 56;
  const bottom = 192;
  const left = 56;
  const right = W - 52;
  const step = (right - left) / (nodes.length - 1);
  const xAt = (i: number) => left + step * i;
  const yAt = (v: number) => bottom - ((bottom - top) * v) / 100;

  const measured = nodes
    .map((n, i) => ({ ...n, i }))
    .filter((n): n is TraceNode & { i: number; value: number } => n.value !== null);

  const segments = measured.slice(0, -1).map((a, idx) => {
    const b = measured[idx + 1];
    const broken = b.i - a.i > 1;
    const verified = a.decoder === "key-only" && b.decoder === "key-only";
    return { a, b, broken, verified };
  });

  return (
    <Frame
      height={height}
      label="Carrier-bit recovery at 0.5 percent combined indel across the project's phases: 16.8 percent for the shipped scheme, 94.1 percent reference-assisted, withdrawn after the audit, 89.5 percent key-only after the blind re-run, 79.1 percent for the stealth-tuned variant."
    >
      <YGrid top={top} bottom={bottom} left={left} right={right} max={100} />

      {segments.map(({ a, b, broken, verified }) => (
        <line
          key={`${a.phase}-${b.phase}`}
          x1={xAt(a.i)}
          y1={yAt(a.value)}
          x2={xAt(b.i)}
          y2={yAt(b.value)}
          stroke={broken ? FAINT : INK}
          strokeWidth={broken ? 1.5 : 2}
          strokeDasharray={broken ? "5 4" : undefined}
          strokeLinecap="round"
          className="journey-draw"
        />
      ))}

      {nodes.map((n, i) => {
        const x = xAt(i);
        const hasValue = n.value !== null;
        const y = hasValue ? yAt(n.value as number) : bottom + 0.5;
        const keyOnly = n.decoder === "key-only";
        const isActive = activePhase === n.phase;
        return (
          <a
            key={n.phase}
            href={`#${n.anchor}`}
            onClick={(e) => {
              if (onSelectPhase) {
                e.preventDefault();
                onSelectPhase(n.phase);
              }
            }}
            aria-label={`Phase ${n.phase}, ${n.short}: ${n.caption}`}
            aria-current={isActive ? "step" : undefined}
            className="group cursor-pointer"
          >
            <rect
              x={Math.max(x - step / 2, 0)}
              y={top - 20}
              width={Math.min(x + step / 2, W) - Math.max(x - step / 2, 0)}
              height={bottom + 60 - top}
              fill="transparent"
            />
            {isActive && (
              <rect
                x={x - 36}
                y={bottom + 10}
                width={72}
                height={48}
                rx={8}
                fill="#fff7ed"
                stroke={CORAL}
                strokeWidth="1"
              />
            )}
            <line x1={x} y1={bottom} x2={x} y2={bottom + 10} stroke={isActive ? CORAL : RULE} strokeWidth="1" />
            {hasValue && (
              <>
                {isActive && (
                  <circle cx={x} cy={y} r="9" fill="none" stroke={CORAL} strokeOpacity="0.35" strokeWidth="2" />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r="5"
                  fill={keyOnly ? CORAL : "#ffffff"}
                  stroke={keyOnly ? "#ffffff" : isActive ? CORAL : FAINT}
                  strokeWidth={keyOnly ? 2 : 1.5}
                />
                <text
                  x={x}
                  y={y - 13}
                  textAnchor="middle"
                  className="font-mono"
                  fontSize="13"
                  fontWeight="600"
                  fill={isActive ? CORAL : keyOnly ? INK : MUTED}
                  stroke="#ffffff"
                  strokeWidth="4"
                  paintOrder="stroke"
                >
                  {(n.value as number).toFixed(1)}%
                </text>
              </>
            )}
            <text
              x={x}
              y={bottom + 28}
              textAnchor="middle"
              className="font-mono group-hover:fill-[#c2410c]"
              fontSize="13"
              fontWeight="600"
              fill={isActive ? CORAL : INK}
            >
              {n.phase}
            </text>
            <text
              x={x}
              y={bottom + 48}
              textAnchor="middle"
              className="group-hover:fill-[#171717]"
              fontSize="12.5"
              fill={isActive ? INK : MUTED}
            >
              {n.short}
            </text>
          </a>
        );
      })}

      <line x1={left} y1={bottom} x2={right} y2={bottom} stroke={MUTED} strokeWidth="1" />
      <text x={left} y={18} className="font-mono" fontSize="12" fill={MUTED}>
        CARRIER-BIT RECOVERY @ 0.5% COMBINED INDEL
      </text>
    </Frame>
  );
}

/* ------------------------------------------------------------- line charts */

export function RateCurves({
  series,
  ticks,
  label,
  legend = true,
}: {
  series: Series[];
  ticks: number[];
  label: string;
  legend?: boolean;
}) {
  const height = legend ? 268 : 236;
  const top = 20;
  const bottom = 186;
  const left = 56;
  const right = W - 20;
  const step = (right - left) / (ticks.length - 1);
  const xAt = (v: number) => left + step * ticks.indexOf(v);
  const yAt = (v: number) => bottom - ((bottom - top) * v) / 100;

  return (
    <Frame height={height} label={label}>
      <YGrid top={top} bottom={bottom} left={left} right={right} max={100} />
      {ticks.map((t) => (
        <g key={t}>
          <line x1={xAt(t)} y1={bottom} x2={xAt(t)} y2={bottom + 8} stroke={RULE} strokeWidth="1" />
          <text
            x={xAt(t)}
            y={bottom + 26}
            textAnchor="middle"
            className="font-mono"
            fontSize="12.5"
            fill={MUTED}
          >
            {t}%
          </text>
        </g>
      ))}
      <line x1={left} y1={bottom} x2={right} y2={bottom} stroke={MUTED} strokeWidth="1" />

      {series.map((s) => (
        <g key={s.id}>
          <polyline
            points={s.points.map((p) => `${xAt(p.x)},${yAt(p.y)}`).join(" ")}
            fill="none"
            stroke={s.color}
            strokeWidth={s.color === CORAL ? 2 : 1.5}
            strokeDasharray={s.dashed ? "5 4" : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {s.points.map((p) => (
            <circle
              key={`${s.id}-${p.x}`}
              cx={xAt(p.x)}
              cy={yAt(p.y)}
              r="3.5"
              fill={s.color}
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          ))}
        </g>
      ))}

      {legend && (
        <g>
          {series.map((s, i) => (
            <g key={`lg-${s.id}`} transform={`translate(${left + i * 190}, ${height - 14})`}>
              <line x1="0" y1="-4" x2="22" y2="-4" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? "5 4" : undefined} />
              <text x="30" y="0" fontSize="12.5" fill={MUTED}>
                {s.label}
              </text>
            </g>
          ))}
        </g>
      )}
    </Frame>
  );
}

/* ------------------------------------------------------------ grouped bars */

export function ArmBars({
  rows,
  metric,
  label,
}: {
  rows: ArmRow[];
  metric: "bit" | "postRs";
  label: string;
}) {
  const height = 272;
  const top = 20;
  const bottom = 194;
  const left = 56;
  const right = W - 20;
  const groupW = (right - left) / rows.length;
  const barW = 26;
  const gap = 8;
  const yAt = (v: number) => bottom - ((bottom - top) * v) / 100;

  const arms = [
    { key: "indexBaseline" as const, label: "Index permutation (key-only)", fill: "#d4d4d8" },
    { key: "blind" as const, label: "Content-anchored, blind (key-only)", fill: CORAL },
    { key: "oracle" as const, label: "Reference-assisted (oracle)", fill: INK },
  ];

  return (
    <Frame height={height} label={label}>
      <YGrid top={top} bottom={bottom} left={left} right={right} max={100} />
      {rows.map((row, gi) => {
        const cx = left + groupW * gi + groupW / 2;
        const startX = cx - (barW * 3 + gap * 2) / 2;
        return (
          <g key={row.rate}>
            {arms.map((arm, ai) => {
              const v = row[arm.key][metric];
              const x = startX + ai * (barW + gap);
              const y = yAt(v);
              return (
                <g key={arm.key}>
                  <rect x={x} y={y} width={barW} height={Math.max(bottom - y, 1)} fill={arm.fill} />
                  <text
                    x={x + barW / 2}
                    y={y - 7}
                    textAnchor="middle"
                    className="font-mono"
                    fontSize="11.5"
                    fill={arm.key === "blind" ? INK : MUTED}
                    fontWeight={arm.key === "blind" ? 600 : 400}
                  >
                    {v.toFixed(1)}
                  </text>
                </g>
              );
            })}
            <text
              x={cx}
              y={bottom + 24}
              textAnchor="middle"
              className="font-mono"
              fontSize="12.5"
              fill={INK}
            >
              {row.rate}
            </text>
            <text x={cx} y={bottom + 41} textAnchor="middle" fontSize="12" fill={MUTED}>
              indel rate
            </text>
          </g>
        );
      })}
      <line x1={left} y1={bottom} x2={right} y2={bottom} stroke={MUTED} strokeWidth="1" />
      <g>
        {arms.map((arm, i) => (
          <g key={`lg-${arm.key}`} transform={`translate(${left + i * 230}, ${height - 10})`}>
            <rect x="0" y="-9" width="11" height="11" fill={arm.fill} />
            <text x="18" y="0" fontSize="12" fill={MUTED}>
              {arm.label}
            </text>
          </g>
        ))}
      </g>
    </Frame>
  );
}

/* ----------------------------------------------------------- detector bars */

export function WardenBars({ rows }: { rows: WardenRow[] }) {
  const rowH = 46;
  const top = 36;
  const height = top + rows.length * rowH + 34;
  const left = 190;
  const right = W - 76;
  const span = right - left;
  const xAt = (auc: number) => left + span * ((auc - 0.5) / 0.5);

  return (
    <Frame
      height={height}
      label="Informed-warden AUC by embedding scheme. Naive embedding is detected at 0.9996 by the k-mer detector; the context-conditioned distribution-preserving embedder falls to 0.7361, and the 1D-CNN falls to 0.5625, close to the 0.5 chance line."
    >
      <text x={left} y={18} className="font-mono" fontSize="12" fill={FAINT}>
        AUC · 0.5 = CHANCE
      </text>
      <line x1={left} y1={top - 10} x2={left} y2={height - 28} stroke={MUTED} strokeWidth="1" />
      <text x={left} y={height - 12} textAnchor="middle" className="font-mono" fontSize="12" fill={MUTED}>
        0.50
      </text>
      <text x={right} y={height - 12} textAnchor="middle" className="font-mono" fontSize="12" fill={MUTED}>
        1.00
      </text>
      <line
        x1={right}
        y1={top - 10}
        x2={right}
        y2={height - 28}
        stroke={RULE}
        strokeWidth="1"
      />

      {rows.map((r, i) => {
        const y = top + i * rowH;
        return (
          <g key={r.id}>
            <text x={left - 14} y={y + 11} textAnchor="end" fontSize="13" fill={INK} fontWeight="500">
              {r.label}
            </text>
            <text x={left - 14} y={y + 27} textAnchor="end" fontSize="11.5" fill={MUTED}>
              {r.note}
            </text>
            <rect x={left} y={y} width={Math.max(xAt(r.kmer) - left, 1)} height="12" fill={INK} />
            <text x={xAt(r.kmer) + 8} y={y + 11} className="font-mono" fontSize="12" fill={INK}>
              {r.kmer.toFixed(3)}
            </text>
            <rect x={left} y={y + 16} width={Math.max(xAt(r.cnn) - left, 1)} height="12" fill={CORAL} />
            <text x={xAt(r.cnn) + 8} y={y + 27} className="font-mono" fontSize="12" fill={MUTED}>
              {r.cnn.toFixed(3)}
            </text>
          </g>
        );
      })}

      <g transform={`translate(${left}, ${height - 12})`}>
        <rect x="150" y="-9" width="11" height="11" fill={INK} />
        <text x="168" y="0" fontSize="12" fill={MUTED}>
          k-mer XGBoost
        </text>
        <rect x="280" y="-9" width="11" height="11" fill={CORAL} />
        <text x="298" y="0" fontSize="12" fill={MUTED}>
          1D-CNN
        </text>
      </g>
    </Frame>
  );
}

/* --------------------------------------------------------------- frontier */

export function FrontierPlot({ points }: { points: FrontierPoint[] }) {
  const height = 296;
  const top = 26;
  const bottom = 214;
  const left = 62;
  const right = W - 150;
  const xAt = (auc: number) => left + (right - left) * ((auc - 0.7) / 0.32);
  const yAt = (v: number) => bottom - ((bottom - top) * v) / 100;

  return (
    <Frame
      height={height}
      label="Detectability against recovery. The blind content-anchored decoder sits at 0.914 k-mer AUC with 93.3 percent payload recovery; the stealth-tuned DP-HEDGES variants trade recovery for lower detectability."
    >
      <YGrid top={top} bottom={bottom} left={left} right={right} max={100} />
      {[0.7, 0.8, 0.9, 1.0].map((t) => (
        <g key={t}>
          <line x1={xAt(t)} y1={top} x2={xAt(t)} y2={bottom} stroke={RULE} strokeWidth="1" />
          <text
            x={xAt(t)}
            y={bottom + 24}
            textAnchor="middle"
            className="font-mono"
            fontSize="12.5"
            fill={MUTED}
          >
            {t.toFixed(2)}
          </text>
        </g>
      ))}
      <text x={right} y={bottom + 44} textAnchor="end" className="font-mono" fontSize="12" fill={MUTED}>
        INFORMED-WARDEN k-mer AUC →
      </text>
      <text x={left} y={16} className="font-mono" fontSize="12" fill={MUTED}>
        ↑ POST-RS PAYLOAD RECOVERY
      </text>

      <g transform={`translate(${left}, ${height - 8})`}>
        <circle cx="5" cy="-4" r="5" fill={CORAL} />
        <text x="18" y="0" fontSize="12" fill={MUTED}>
          Key-only decoder
        </text>
        <circle cx="155" cy="-4" r="5" fill="#ffffff" stroke={MUTED} strokeWidth="1.5" />
        <text x="168" y="0" fontSize="12" fill={MUTED}>
          Reference-assisted (oracle upper bound)
        </text>
      </g>

      {points.map((p) => {
        const keyOnly = p.decoder === "key-only";
        const x = xAt(p.kmerAuc);
        const y = yAt(p.postRs);
        const lx = x + p.dx;
        const ly = y + p.dy;
        return (
          <g key={p.id}>
            {Math.abs(p.dy) > 16 && (
              <line x1={x} y1={y} x2={lx} y2={ly - 11} stroke={RULE} strokeWidth="1" />
            )}
            <circle
              cx={x}
              cy={y}
              r="6"
              fill={keyOnly ? CORAL : "#ffffff"}
              stroke={keyOnly ? "#ffffff" : MUTED}
              strokeWidth={keyOnly ? 2 : 1.5}
            />
            <text
              x={lx}
              y={ly}
              textAnchor={p.anchor}
              fontSize="12.5"
              fill={INK}
              fontWeight={keyOnly ? 600 : 400}
            >
              {p.label}
            </text>
            <text
              x={lx}
              y={ly + 15}
              textAnchor={p.anchor}
              className="font-mono"
              fontSize="11.5"
              fill={MUTED}
            >
              {p.condition}
            </text>
          </g>
        );
      })}
    </Frame>
  );
}

/* ----------------------------------------------------------- attack decay */

export function AttackDecay({ series }: { series: Series[] }) {
  const height = 286;
  const top = 20;
  const bottom = 186;
  const left = 56;
  const right = W - 20;
  const xAt = (v: number) => left + ((right - left) * v) / 100;
  const yAt = (v: number) => bottom - ((bottom - top) * v) / 100;

  return (
    <Frame
      height={height}
      label="Bit recovery under an optimized re-encoding attack. As the attacker rewrites 25 to 100 percent of carrier sites, HelixSign falls from 86 percent to 46.9 percent and post-RS payload recovery reaches zero beyond 25 percent coverage."
    >
      <YGrid top={top} bottom={bottom} left={left} right={right} max={100} />
      <line
        x1={left}
        y1={yAt(50)}
        x2={right}
        y2={yAt(50)}
        stroke={FAINT}
        strokeWidth="1"
        strokeDasharray="3 4"
      />
      <text x={left + 6} y={yAt(50) - 7} className="font-mono" fontSize="11.5" fill={MUTED}>
        CHANCE
      </text>
      {[0, 25, 50, 75, 100].map((t) => (
        <g key={t}>
          <line x1={xAt(t)} y1={bottom} x2={xAt(t)} y2={bottom + 8} stroke={RULE} strokeWidth="1" />
          <text x={xAt(t)} y={bottom + 26} textAnchor="middle" className="font-mono" fontSize="12.5" fill={MUTED}>
            {t}%
          </text>
        </g>
      ))}
      <text x={right} y={bottom + 44} textAnchor="end" className="font-mono" fontSize="12" fill={MUTED}>
        SHARE OF CARRIER SITES REWRITTEN →
      </text>
      <line x1={left} y1={bottom} x2={right} y2={bottom} stroke={MUTED} strokeWidth="1" />

      {series.map((s) => (
        <g key={s.id}>
          <polyline
            points={s.points.map((p) => `${xAt(p.x)},${yAt(p.y)}`).join(" ")}
            fill="none"
            stroke={s.color}
            strokeWidth={s.color === CORAL ? 2 : 1.5}
            strokeDasharray={s.dashed ? "5 4" : undefined}
            strokeLinejoin="round"
          />
          {s.points.map((p) => (
            <circle key={`${s.id}-${p.x}`} cx={xAt(p.x)} cy={yAt(p.y)} r="3.5" fill={s.color} stroke="#ffffff" strokeWidth="1.5" />
          ))}
        </g>
      ))}

      <g>
        {series.map((s, i) => (
          <g key={`lg-${s.id}`} transform={`translate(${left + i * 200}, ${height - 10})`}>
            <line
              x1="0"
              y1="-4"
              x2="22"
              y2="-4"
              stroke={s.color}
              strokeWidth="2"
              strokeDasharray={s.dashed ? "5 4" : undefined}
            />
            <text x="30" y="0" fontSize="12.5" fill={MUTED}>
              {s.label}
            </text>
          </g>
        ))}
      </g>
    </Frame>
  );
}
