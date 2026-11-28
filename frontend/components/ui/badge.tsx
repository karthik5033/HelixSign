import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium transition-colors duration-150 focus:outline-none focus:ring-1 focus:ring-[#171717]",
  {
    variants: {
      variant: {
        default: "border-[#e5e7eb] bg-[#f4f4f5] text-[#171717]",
        secondary: "border-[#e5e7eb] bg-[#fafafa] text-[#6b7280]",
        destructive: "border-[#e5e7eb] bg-[#f4f4f5] text-[#171717]",
        outline: "border-[#e5e7eb] bg-[#ffffff] text-[#6b7280]",
        success: "border-[#e5e7eb] bg-[#fafafa] text-[#171717]",
        warning: "border-[#e5e7eb] bg-[#fafafa] text-[#6b7280]",
        critical: "border-[#e5e7eb] bg-[#f4f4f5] text-[#171717]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
