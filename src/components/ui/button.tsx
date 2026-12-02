import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-semibold whitespace-nowrap transition-all duration-200 outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "border-unisa-green/45 bg-unisa-forest text-white shadow-[0_4px_6px_-1px_rgba(5,14,11,0.22),0_2px_4px_-1px_rgba(0,143,90,0.14)] hover:-translate-y-px hover:border-unisa-green/75 hover:bg-unisa-forest-2",
        mesh: "unisa-mesh hover:-translate-y-px hover:border-unisa-green/80",
        outline:
          "border-unisa-forest-2 bg-transparent text-unisa-forest hover:bg-unisa-abyss/6 aria-expanded:bg-unisa-abyss/6 dark:border-unisa-green/65 dark:text-unisa-text dark:hover:bg-unisa-green/18 dark:aria-expanded:bg-unisa-green/18",
        secondary:
          "border-unisa-control bg-unisa-canvas text-unisa-accent hover:border-unisa-green/40 aria-expanded:bg-unisa-canvas",
        ghost:
          "text-unisa-text hover:bg-unisa-canvas hover:text-unisa-accent aria-expanded:bg-unisa-canvas",
        destructive:
          "border-unisa-danger/25 bg-unisa-danger-soft text-unisa-danger hover:border-unisa-danger/50 focus-visible:border-unisa-danger/40 focus-visible:ring-unisa-danger/20",
        link: "text-unisa-accent underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-10 gap-2 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1 rounded-[min(var(--radius-md),12px)] px-3 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 gap-2 px-5 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        icon: "size-9",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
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
