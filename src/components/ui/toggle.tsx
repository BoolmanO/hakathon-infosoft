import * as TogglePrimitive from "@radix-ui/react-toggle";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// Adapted from shadcn/ui's New York toggle to use Kerno's color and focus styles.
const toggleVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-(--space-6) rounded-8 text-sm font-medium whitespace-nowrap outline-none hover:bg-fill hover:text-ink disabled:pointer-events-none disabled:opacity-50 data-[state=on]:bg-primary-soft data-[state=on]:text-primary [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        outline: "border border-control-line bg-surface",
      },
      size: {
        default: "h-9 min-w-9 px-(--space-6)",
        sm: "h-8 min-w-8 px-(--space-6)",
        lg: "h-10 min-w-10 px-(--space-12)",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export function Toggle({
  className,
  variant,
  size,
  ...props
}: ComponentProps<typeof TogglePrimitive.Root> & VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    />
  );
}
