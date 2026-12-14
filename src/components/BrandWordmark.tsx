import type { ImgHTMLAttributes } from "react";
import black from "@/assets/drake-wordmark-black.svg";
import white from "@/assets/drake-wordmark-white.svg";
import { cn } from "@/lib/utils";

/** Outlined owner-supplied lettering: independent of font loading, legible in both themes. */
export function BrandWordmark({ tone = "auto", className, style, ...props }: Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & { tone?: "auto" | "black" | "white" }) {
  return <img {...props} src={tone === "white" ? white : black} alt="Drake Fitness" className={cn("object-contain", tone === "auto" && "dark:invert", className)} style={{ ...style, aspectRatio: undefined }} />;
}
