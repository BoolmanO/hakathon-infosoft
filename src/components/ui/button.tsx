import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/utils";

// Adapted from the shadcn/ui New York button.
const buttonVariants = cva(
  "inline-flex min-h-10 cursor-pointer items-center justify-center gap-(--space-6) rounded-8 px-(--space-12) py-(--space-6) text-sm font-medium disabled:cursor-wait disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border border-primary bg-primary text-primary-foreground hover:border-primary-hover hover:bg-primary-hover",
        outline: "border border-line bg-surface hover:bg-fill",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

type ButtonProps = ComponentPropsWithoutRef<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, asChild = false, ...props }, ref,
) {
  const Component = asChild ? Slot : "button";

  return <Component ref={ref} data-slot="button" className={cn(buttonVariants({ variant, className }))} {...props} />;
});
