import { Slot, Slottable } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { GlassLayer } from "@/components/liquid-glass/glass-layer";
import { cn } from "@/lib/utils";

// Keep shadcn's slot semantics for links, refs and native form buttons.
// The host doubles as the fallback when WebGL2 isn't available.
const buttonVariants = cva(
  "glass-button relative inline-flex max-w-full cursor-pointer items-center justify-center gap-2 rounded-full border text-center font-semibold select-none disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        outline: "border-line bg-raised text-ink",
        clear: "border-(--glass-edge) bg-surface/60 text-ink backdrop-blur-lg",
      },
      size: {
        sm: "min-h-8 px-3 py-1 text-[13px] [&_svg]:size-3.5",
        md: "min-h-10 px-4 py-1.5 text-sm [&_svg]:size-4",
        lg: "min-h-12 px-6 py-2 text-[15px] [&_svg]:size-4.5",
      },
    },
    defaultVariants: { variant: "default", size: "md" },
  },
);

const optics = { shadow: 0, inner: 0.45, caustic: 0.6 };
const clearOptics = { ...optics, refraction: 0.7, dark: { tintColor: "#242240" } };

type ButtonProps = ComponentPropsWithoutRef<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, asChild = false, children, ...props }, ref,
) {
  const Component = asChild ? Slot : "button";
  const clear = variant === "clear";
  return (
    <Component
      ref={ref}
      data-slot="button"
      data-glass-host=""
      data-variant={variant ?? "default"}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      <GlassLayer
        material={clear ? "clear" : "tinted"}
        tint={clear ? 0.58 : undefined}
        blur={clear ? 7 : 0}
        optics={clear ? clearOptics : optics}
      />
      <Slottable>{children}</Slottable>
    </Component>
  );
});
