import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-12 w-full rounded-xl border border-[#e7e2dc] bg-white px-3 text-base text-[#1c1c1c] outline-none placeholder:text-[#8a8a8a] focus:border-[#7d1e32]",
        className,
      )}
      {...props}
    />
  );
}
