import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("rounded-md bg-[#f4f4f5]", className)}
      {...props}
    />
  );
}

export { Skeleton };
