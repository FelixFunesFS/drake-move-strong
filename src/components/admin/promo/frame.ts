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

/** Where the Schedule Board puts its photo band and timetable, and how many classes fit before a "+ more" line. */
export function scheduleBoardLayout(frame: Frame) {
  const { w, h, u, pad } = frame;
  const wide = frame.orient === "wide";
  const story = frame.safe.top > 0;
  const square = frame.orient === "square";
  // Feed sizes are read on a phone at arm's length, so their rows are set larger than a banner's.
  const k = wide ? 1 : square ? 1.15 : 1.22;
  const band: Rect = wide ? { x: 0, y: 0, w: w * 0.46, h } : { x: 0, y: 0, w, h: h * 0.36 };
  const board: Rect = wide
    ? { x: w * 0.42, y: pad * 0.9, w: w * 0.58 - pad, h: h - pad * 1.8 }
    : { x: pad, y: h * (story ? 0.36 : square ? 0.33 : 0.34), w: w - 2 * pad, h: h * (story ? 0.4 : square ? 0.5 : 0.49) };
  const inset = Math.max(12, 22 * u);
  const rowH = Math.max(30, 54 * u * k);
  return { band, board, inset, rowH, k, capacity: Math.max(1, Math.floor((board.h - inset * 2) / rowH)) };
}
