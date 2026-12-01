import * as ProgressPrimitive from "@radix-ui/react-progress";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// Adapted from the shadcn/ui Radix progress component.
export function Progress({ className, value = 0, ...props }: ComponentProps<typeof ProgressPrimitive.Root>) {
  return (
    <ProgressPrimitive.Root {...props} value={value}
      className={cn("relative h-1.5 w-full overflow-hidden rounded-full bg-library-soft", className)}>
      <ProgressPrimitive.Indicator className="h-full w-full bg-library motion-safe:transition-transform"
        style={{ transform: `translateX(-${100 - (value ?? 0)}%)` }} />
    </ProgressPrimitive.Root>
  );
}
