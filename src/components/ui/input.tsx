import { GlassLayer } from "@/components/liquid-glass/glass-layer";
import { cn } from "@/lib/utils";
import type { ComponentProps } from "react";

const fieldOptics = { shadow: 0, inner: 0.25, reflection: 0.25, rim: 0.65 };

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <span data-glass-host="" className={cn(
      "glass-input relative block w-full min-w-0 rounded-full border border-control-line/55 bg-raised text-ink has-disabled:opacity-55",
      className,
    )}>
      <GlassLayer material="tinted" swell={false} pull={false} optics={fieldOptics} />
      <input
        data-slot="input"
        className="relative h-10 w-full min-w-0 rounded-full bg-transparent px-4 text-sm placeholder:text-muted focus-visible:outline-none disabled:cursor-not-allowed"
        {...props}
      />
    </span>
  );
}
