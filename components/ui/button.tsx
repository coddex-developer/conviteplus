import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-sm font-semibold whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform] duration-180 outline-none select-none focus-visible:ring-2 focus-visible:ring-app-ring/45 focus-visible:ring-offset-2 focus-visible:ring-offset-app-canvas active:not-aria-[haspopup]:translate-y-px active:not-aria-[haspopup]:scale-[0.985] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-app-danger aria-invalid:ring-2 aria-invalid:ring-app-danger/25 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-app-brand text-app-brand-fg shadow-app-xs hover:bg-app-brand-strong",
        outline:
          "border-app-line-strong bg-app-surface text-app-ink shadow-app-xs hover:border-app-brand/40 hover:bg-app-brand-soft/60 hover:text-app-brand-ink aria-expanded:bg-app-brand-soft aria-expanded:text-app-brand-ink",
        secondary:
          "bg-app-surface-muted text-app-ink hover:bg-app-brand-soft hover:text-app-brand-ink aria-expanded:bg-app-brand-soft aria-expanded:text-app-brand-ink",
        ghost:
          "text-app-ink-muted hover:bg-app-surface-muted hover:text-app-ink aria-expanded:bg-app-surface-muted aria-expanded:text-app-ink",
        destructive:
          "bg-app-danger-soft text-app-danger-ink hover:bg-app-danger/15 focus-visible:ring-app-danger/35",
        link: "text-app-brand underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-9 gap-1.5 px-3.5 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-6 gap-1 rounded-app-sm px-2 text-xs in-data-[slot=button-group]:rounded-app-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-app-sm px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-app-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10 gap-2 px-4 has-data-[icon=inline-end]:pr-3.5 has-data-[icon=inline-start]:pl-3.5",
        icon: "size-9",
        "icon-xs":
          "size-6 rounded-app-sm in-data-[slot=button-group]:rounded-app-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7 rounded-app-sm in-data-[slot=button-group]:rounded-app-md",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
