import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { TrendingUp, TrendingDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface MetricCardProps {
  title: string;
  value: string | number;
  change?: string;
  isPositive?: boolean;
  subtext?: string;
  icon?: React.ReactNode;
  className?: string;
  showTrendIcon?: boolean;
}

export function MetricCard({
  title,
  value,
  change,
  isPositive = true,
  subtext,
  icon,
  className,
  showTrendIcon,
}: MetricCardProps) {
  const hasTrendPrefix = typeof change === "string" && (change.startsWith("+") || change.startsWith("-"));
  const shouldShowTrend = showTrendIcon ?? hasTrendPrefix;

  return (
    <Card className={cn("min-h-[160px] overflow-hidden border border-[#e5e7eb] bg-[#ffffff] transition-colors duration-150", className)}>
      <CardContent className="p-5 flex flex-col justify-between h-full">
        {/* Top Header: Title and Icon */}
        <div className="flex items-start justify-between gap-3 min-h-8">
          <span className="text-xs leading-5 font-medium text-[#6b7280]" title={title}>
            {title}
          </span>
          {icon && (
            <div className="p-1.5 rounded-lg bg-[#fafafa] border border-[#e5e7eb] text-[#6b7280] shrink-0 flex items-center justify-center">
              {icon}
            </div>
          )}
        </div>

        {/* Value and Change Badge */}
        <div className="mt-3 flex items-center justify-between gap-3 flex-wrap">
          <div
            className={cn(
              "min-w-0 font-semibold tracking-tight text-[#171717] font-mono leading-tight break-words",
              String(value).length > 8 ? "text-xl sm:text-2xl" : "text-2xl sm:text-[28px] whitespace-nowrap",
            )}
          >
            {value}
          </div>
          {change && (
            <div className="inline-flex items-center gap-1 text-xs font-medium font-mono px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap bg-[#fafafa] text-[#6b7280] border border-[#e5e7eb]">
              {shouldShowTrend && (
                isPositive ? (
                  <TrendingUp className="h-3 w-3 shrink-0" strokeWidth={1.5} />
                ) : (
                  <TrendingDown className="h-3 w-3 shrink-0" strokeWidth={1.5} />
                )
              )}
              <span>{change}</span>
            </div>
          )}
        </div>

        {/* Subtext description */}
        {subtext && (
          <p className="mt-3 text-xs leading-5 text-[#6b7280] font-sans" title={subtext}>
            {subtext}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
