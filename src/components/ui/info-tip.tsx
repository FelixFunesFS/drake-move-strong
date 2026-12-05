import * as React from "react";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface TipProps {
  /** The explanation shown on hover, keyboard focus or tap. */
  tip: React.ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  className?: string;
}

const bubble = "max-w-[16rem] text-xs font-normal normal-case leading-relaxed tracking-normal";

/**
 * A small "i" that explains the thing beside it. Opens on hover and keyboard focus like any tooltip,
 * and also on tap, because phones have no hover.
 */
export function InfoTip({ tip, label = "More information", side = "top", className }: TipProps & { label?: string }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Tooltip open={open} onOpenChange={setOpen} delayDuration={150}>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          onClick={(event) => { event.preventDefault(); event.stopPropagation(); setOpen((value) => !value); }}
          className={cn(
            "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full align-middle text-muted-foreground transition-colors hover:bg-highlight hover:text-highlight-foreground",
            "!min-h-0",
            className,
          )}
        >
          <Info className="h-3.5 w-3.5" aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent side={side} className={bubble}>{tip}</TooltipContent>
    </Tooltip>
  );
}

/** Wraps an existing control (usually an icon-only button) with a tooltip. The control keeps its own accessible name. */
export function WithTip({ tip, side = "top", children }: TipProps & { children: React.ReactElement }) {
  return (
    <Tooltip delayDuration={250}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side} className={bubble}>{tip}</TooltipContent>
    </Tooltip>
  );
}
