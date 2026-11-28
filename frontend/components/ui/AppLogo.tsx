import React from "react";
import { cn } from "@/lib/utils";

interface AppLogoProps {
  className?: string;
  size?: "sm" | "md" | "lg" | "xl";
  showText?: boolean;
  name?: string;
  showBadge?: boolean;
}

export function AppLogo({
  className,
  size = "md",
  showText = true,
  name = "HelixSign",
  showBadge = true,
}: AppLogoProps) {
  const iconSizes = {
    sm: "w-6 h-6",
    md: "w-7 h-7",
    lg: "w-9 h-9",
    xl: "w-12 h-12",
  };

  const textSizes = {
    sm: "text-sm",
    md: "text-base",
    lg: "text-lg",
    xl: "text-xl",
  };

  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <div className={cn("relative flex items-center justify-center shrink-0", iconSizes[size])}>
        <svg
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full select-none"
          aria-hidden="true"
        >
          {showBadge && (
            <rect
              x="1"
              y="1"
              width="30"
              height="30"
              rx="8"
              fill="#ffffff"
              stroke="#e5e7eb"
              strokeWidth="1.2"
            />
          )}

          {/* Carrier Base-Pair Rungs */}
          <line x1="10" y1="9" x2="22" y2="9" stroke="#d4d4d8" strokeWidth="1.3" strokeLinecap="round" />
          <line x1="12" y1="12.5" x2="20" y2="12.5" stroke="#d4d4d8" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="12" y1="16" x2="20" y2="16" stroke="#f97316" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="16" cy="16" r="2.2" fill="#f97316" />
          <line x1="12" y1="19.5" x2="20" y2="19.5" stroke="#d4d4d8" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="10" y1="23" x2="22" y2="23" stroke="#d4d4d8" strokeWidth="1.3" strokeLinecap="round" />

          {/* Back Strand */}
          <path
            d="M 22.5 5.5 C 23.5 10 19 13.5 16 16 C 13 18.5 8.5 22 9.5 26.5"
            stroke="#9ca3af"
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {/* Front Strand */}
          <path
            d="M 9.5 5.5 C 8.5 10 13 13.5 16 16 C 19 18.5 23.5 22 22.5 26.5"
            stroke="#171717"
            strokeWidth="2.4"
            strokeLinecap="round"
          />

          {/* Terminal Caps */}
          <circle cx="9.5" cy="5.5" r="1.5" fill="#171717" />
          <circle cx="22.5" cy="5.5" r="1.5" fill="#9ca3af" />
          <circle cx="9.5" cy="26.5" r="1.5" fill="#9ca3af" />
          <circle cx="22.5" cy="26.5" r="1.5" fill="#171717" />
        </svg>
      </div>

      {showText && (
        <span
          className={cn(
            "font-semibold text-[#171717] tracking-[-0.03em] leading-none font-sans",
            textSizes[size]
          )}
        >
          {name}
        </span>
      )}
    </div>
  );
}
