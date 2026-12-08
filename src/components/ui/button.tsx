import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "app-button inline-flex items-center justify-center gap-2 text-sm font-semibold uppercase tracking-wide ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90 rounded-[10px]",
        gold: "bg-drake-gold text-drake-dark hover:bg-drake-gold-hover rounded-[10px]",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-[10px]",
        outline: "border border-input bg-background hover:bg-highlight hover:text-highlight-foreground rounded-[10px]",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80 rounded-[10px]",
        ghost: "hover:bg-highlight hover:text-highlight-foreground rounded-md",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 px-3",
        lg: "h-11 px-8 py-6 text-base",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
  loadingText?: string;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, loadingText, disabled, children, onClick, ...props }, ref) => {
    const blocked = disabled || loading;
    const classes = cn(buttonVariants({ variant, size, className }));
    // Slot keeps the link/trigger's single-child contract; never inject spinner siblings into it.
    if (asChild) {
      const child = blocked && React.isValidElement<{ onClick?: React.MouseEventHandler; onKeyDown?: React.KeyboardEventHandler }>(children)
        ? React.cloneElement(children, { onClick: event => { event.preventDefault(); event.stopPropagation(); },
          onKeyDown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); } } })
        : children;
      const slotProps = { ...props, disabled: blocked };
      return <Slot ref={ref} className={classes} {...slotProps} aria-busy={loading || props['aria-busy']}
        aria-disabled={blocked || props['aria-disabled']} data-loading={loading || undefined}
        onClick={(event: React.MouseEvent<HTMLButtonElement>) => {
          if (blocked) { event.preventDefault(); event.stopPropagation(); return; }
          onClick?.(event);
        }}>{child}</Slot>;
    }
    return <button ref={ref} className={classes} {...props} disabled={blocked}
      aria-busy={loading || props['aria-busy']} data-loading={loading || undefined} onClick={onClick}>
      {loadingText ? <span className="grid min-w-0 items-center">
        <span className={cn("col-start-1 row-start-1 inline-flex items-center justify-center gap-2", loading && "invisible")} aria-hidden={loading || undefined}>{children}</span>
        {/* Reserve both labels' dimensions, so pending feedback never moves adjacent actions. */}
        <span className={cn("col-start-1 row-start-1 inline-flex items-center justify-center gap-2", !loading && "invisible")} aria-hidden={!loading || undefined}>
          <Loader2 className={cn(loading && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />{loadingText}
        </span>
      </span> : <>{loading && <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}{children}</>}
    </button>;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
