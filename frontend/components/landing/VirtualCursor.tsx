"use client";

import React from "react";

interface VirtualCursorProps {
  visible: boolean;
  x: number;
  y: number;
  isClicking: boolean;
  label: string;
  narrative: string;
}

export function VirtualCursor({
  visible,
  x,
  y,
  isClicking,
  label,
  narrative,
}: VirtualCursorProps) {
  return (
    <div
      className={`pointer-events-none absolute z-50 transition-opacity duration-500 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
      style={{
        transform: `translate3d(${x}px, ${y}px, 0)`,
        transition: "transform 1150ms cubic-bezier(0.25, 0.85, 0.35, 1), opacity 400ms ease",
        left: 0,
        top: 0,
      }}
    >
      <div className="relative flex items-start">
        {/* Proper OS Arrow Pointer (Dark fill + Crisp white outline) */}
        <div
          className={`transition-transform duration-200 ease-out origin-top-left ${
            isClicking ? "scale-[0.86] translate-x-[1px] translate-y-[2px]" : "scale-100"
          }`}
        >
          <svg
            className="w-5 h-5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.25)]"
            viewBox="0 0 24 24"
            fill="none"
          >
            <path
              d="M4.5 2.5L19.5 11.5L12.5 13.8L9.2 20.5L4.5 2.5Z"
              fill="#171717"
              stroke="#ffffff"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {/* Crisp White Action Description Popup */}
        <div className="ml-2 mt-3 px-3 py-2 rounded-lg bg-[#ffffff] border border-[#e5e7eb] text-[#171717] shadow-md max-w-[240px]">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold leading-tight">
            <span className="w-1.5 h-1.5 rounded-full bg-[#f97316] shrink-0" />
            <span>{label}</span>
          </div>
          <p className="text-[10px] text-[#6b7280] mt-0.5 leading-snug">{narrative}</p>
        </div>
      </div>
    </div>
  );
}
