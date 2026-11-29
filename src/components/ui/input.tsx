import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// Adapted from the shadcn/ui New York input.
export function Input({ className, type, ...props }: ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-md border border-control-line bg-surface px-3 text-sm placeholder:text-muted focus-visible:border-primary focus-visible:outline-none aria-invalid:border-review disabled:opacity-55",
        className,
      )}
      {...props}
    />
  );
}
