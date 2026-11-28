import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "min-h-24 w-full rounded-xl border border-[#e7e2dc] bg-white px-3 py-3 text-base text-[#1c1c1c] outline-none placeholder:text-[#8a8a8a] focus:border-[#7d1e32]",
        className,
      )}
      {...props}
    />
  );
}
