import type { SVGProps } from "react";
import wordmark from "@/assets/drake-wordmark-black.svg?raw";
import { cn } from "@/lib/utils";

// Reuse the original outlined lettering, not a font-dependent replacement.
const outline = wordmark.match(/<path d="([^"]+)"/)![1];

/** Semantic ink follows the local theme; explicit tones handle fixed dark/light surfaces. */
export function BrandWordmark({ tone = "auto", alt = "Drake Fitness", loading: _loading, className, style, ...props }: SVGProps<SVGSVGElement> & { alt?: string; loading?: "eager" | "lazy"; tone?: "auto" | "black" | "white" }) {
  return <svg {...props} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 7380 713" role="img" aria-label={alt} className={cn("object-contain", tone === "auto" ? "text-foreground" : tone === "white" ? "text-white" : "text-drake-dark", className)} style={style}>
    <g transform="translate(-18 713) scale(1 -1)" fill="currentColor"><path d={outline} /></g>
  </svg>;
}
