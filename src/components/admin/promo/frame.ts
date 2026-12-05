import type { ExportSizeSpec } from "@/lib/graphics/export";
import type { GraphicsPalettePreset } from "@/lib/graphics/palette";
import type { PromoSlide } from "./types";

export interface Rect { x: number; y: number; w: number; h: number }

/** Everything a layout needs to place itself on one canvas size. All numbers are canvas pixels. */
export interface Frame {
  w: number;
  h: number;
  /** wide: landscape banners. square and tall: feed and story sizes. */
  orient: "wide" | "square" | "tall";
  /** 600px email sizes: fewer elements, firmer minimum type sizes. */
  compact: boolean;
  /** The shortest banner has no room for a supporting sentence. */
  showBody: boolean;
  /** Scale unit: 1 on the 1200x630 link preview. */
  u: number;
  pad: number;
  /** Space the story format must leave clear for the app's own buttons. Zero on every other size. */
  safe: { top: number; bottom: number };
  preset: GraphicsPalettePreset;
  type: { kicker: number; headline: number; body: number; footer: number; pill: number };
  /** CSS filter references defined once per canvas. */
  fx: { duotone: string; grain: string };
}

const BASE_AREA = Math.sqrt(1200 * 630);

export function buildFrame(spec: ExportSizeSpec, preset: GraphicsPalettePreset, fx: Frame["fx"]): Frame {
  const { width: w, height: h } = spec;
  const u = Math.sqrt(w * h) / BASE_AREA;
  const ratio = w / h;
  return {
    w,
    h,
    orient: ratio > 1.2 ? "wide" : ratio > 0.9 ? "square" : "tall",
    compact: w <= 600,
    showBody: h > 300,
    u,
    pad: Math.round(56 * u),
    safe: ratio < 0.6 ? { top: Math.round(h * 0.09), bottom: Math.round(h * 0.13) } : { top: 0, bottom: 0 },
    preset,
    type: {
      kicker: Math.max(10, 15 * u),
      headline: 64 * u,
      body: Math.max(12.5, 20 * u),
      footer: Math.max(9.5, 13 * u),
      pill: Math.max(10.5, 15 * u),
    },
    fx,
  };
}

/** Shrinks display type as the text grows, so long headlines wrap to the same block instead of overflowing. */
export function fitText(text: string, size: number, comfortable: number, floor = 0.56): number {
  const length = text.trim().length;
  if (length <= comfortable) return size;
  return size * Math.max(floor, Math.pow(comfortable / length, 0.6));
}

export interface TemplateProps {
  frame: Frame;
  slide: PromoSlide;
}
