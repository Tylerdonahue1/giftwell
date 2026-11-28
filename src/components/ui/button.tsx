import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-base font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7d1e32]",
  {
    variants: {
      variant: {
        default: "bg-[#7d1e32] text-white hover:bg-[#641828]",
        outline: "border border-[#e7e2dc] bg-white hover:bg-[#faf8f6]",
        ghost: "bg-transparent hover:bg-[#f3f1ee]",
        black: "bg-[#1c1c1c] text-white hover:bg-black",
      },
      size: {
        default: "h-12 px-5",
        chip: "h-11 px-4",
        icon: "size-11",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export function Button({
  className,
  variant,
  size,
  type = "button",
  ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
