import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border font-semibold tracking-wide whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "border-app-line bg-app-surface-muted text-app-ink-muted",
        brand: "border-app-brand/25 bg-app-brand-soft text-app-brand-ink",
        accent: "border-app-accent/30 bg-app-accent-soft text-app-accent-ink",
        success: "border-app-success/30 bg-app-success-soft text-app-success-ink",
        warning: "border-app-warning/35 bg-app-warning-soft text-app-warning-ink",
        danger: "border-app-danger/30 bg-app-danger-soft text-app-danger-ink",
        info: "border-app-info/30 bg-app-info-soft text-app-info-ink",
        solid: "border-transparent bg-app-brand text-app-brand-fg",
      },
      size: {
        sm: "px-2 py-0.5 text-[10px]",
        md: "px-2.5 py-0.5 text-[11px]",
        lg: "px-3 py-1 text-xs",
      },
    },
    defaultVariants: {
      tone: "neutral",
      size: "md",
    },
  }
);

function Badge({
  className,
  tone,
  size,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span className={cn(badgeVariants({ tone, size }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
