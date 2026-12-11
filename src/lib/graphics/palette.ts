import { parse, wcagContrast } from "culori";
import { GRAPHICS_PALETTE } from "./tokens";

export { GRAPHICS_PALETTE };

export type PalettePresetId =
  | "studio-night"
  | "tide"
  | "ember-offer"
  | "field"
  | "classic-brand"
  | "daylight"
  | "mineral"
  | "raw-charcoal"
  | "clean-studio"
  | "deep-teal"
  | "voltage-gold";

/**
 * One colour scheme for a generated graphic. Every layout reads colours by role, never by hue, so the eye path
 * stays the same in each preset: one focal element, then the headline, then support, then the ground.
 */
export interface GraphicsPalettePreset {
  id: PalettePresetId;
  name: string;
  description: string;
  /** Light presets need the dark logo and darker photo fades. */
  isLight: boolean;
  /** Canvas base. */
  ground: string;
  /** Raised plane: floating cards, plates and boards. */
  surface: string;
  headline: string;
  body: string;
  /** Kickers, rules and small labels. */
  support: string;
  /** The single element the eye should land on first. */
  focal: string;
  focalText: string;
  /** Colour washed over photos so different pictures sit in one family. */
  tint: string;
  duotoneShadow: string;
  duotoneHighlight: string;
}

const { ground, neutrals, focal, support } = GRAPHICS_PALETTE;

/** Curated refresh collection; existing schemes stay available for saved graphics. */
export const REFRESH_PRESETS: GraphicsPalettePreset[] = [
  { id: "raw-charcoal", name: "Raw Charcoal", description: "Monochrome studio photography, crisp white type and one gold focal.", isLight: false,
    ground: ground.charcoal, surface: ground.ink, headline: neutrals.white, body: neutrals.mist, support: support.tideLight,
    focal: focal.gold, focalText: ground.ink, tint: ground.ink, duotoneShadow: ground.ink, duotoneHighlight: neutrals.white },
  { id: "clean-studio", name: "Clean Studio", description: "Cool white, deep teal type and a precise dark focal. Natural photography.", isLight: true,
    ground: neutrals.white, surface: neutrals.mist, headline: ground.deepTeal, body: neutrals.graphite, support: ground.teal,
    focal: ground.ink, focalText: neutrals.white, tint: support.tide, duotoneShadow: ground.deepTeal, duotoneHighlight: neutrals.white },
  { id: "deep-teal", name: "Deep Teal", description: "Signature teal, bright type and gold emphasis. Rich cinematic photography.", isLight: false,
    ground: ground.deepTeal, surface: ground.ink, headline: neutrals.white, body: neutrals.mist, support: support.tideLight,
    focal: focal.gold, focalText: ground.ink, tint: ground.teal, duotoneShadow: ground.ink, duotoneHighlight: support.tide },
  { id: "voltage-gold", name: "High-Voltage Gold", description: "Dark athletic ground and bold gold framing. For launches and promotions.", isLight: false,
    ground: ground.ink, surface: ground.charcoal, headline: neutrals.white, body: neutrals.mist, support: support.tideLight,
    focal: focal.gold, focalText: ground.ink, tint: ground.deepTeal, duotoneShadow: ground.ink, duotoneHighlight: focal.gold },
];

export const PALETTE_PRESETS: GraphicsPalettePreset[] = [
  ...REFRESH_PRESETS,
  {
    id: "studio-night",
    name: "Studio Night",
    description: "Ink ground, gold focal, sage support. The default for offers.",
    isLight: false,
    ground: ground.ink,
    surface: ground.charcoal,
    headline: neutrals.bone,
    body: neutrals.stone,
    support: support.sage,
    focal: focal.gold,
    focalText: ground.ink,
    tint: ground.deepTeal,
    duotoneShadow: ground.ink,
    duotoneHighlight: ground.teal,
  },
  {
    id: "tide",
    name: "Tide",
    description: "Deep teal ground with bone type and gold accent. Calm and on-brand.",
    isLight: false,
    ground: ground.deepTeal,
    surface: ground.ink,
    headline: neutrals.bone,
    body: neutrals.stone,
    support: support.tideLight,
    focal: focal.gold,
    focalText: ground.ink,
    tint: ground.teal,
    duotoneShadow: ground.ink,
    duotoneHighlight: support.tide,
  },
  {
    id: "classic-brand",
    name: "Classic Brand",
    description: "Charcoal, deep teal and Drake gold: closest to the website.",
    isLight: false,
    ground: ground.charcoal,
    surface: ground.deepTeal,
    headline: neutrals.bone,
    body: neutrals.stone,
    support: support.tideLight,
    focal: focal.gold,
    focalText: ground.ink,
    tint: ground.deepTeal,
    duotoneShadow: ground.charcoal,
    duotoneHighlight: ground.teal,
  },
  {
    id: "ember-offer",
    name: "Ember Offer",
    description: "Charcoal with an ember focal for deadlines and prices.",
    isLight: false,
    ground: ground.charcoal,
    surface: ground.ink,
    headline: neutrals.bone,
    body: neutrals.stone,
    support: support.clay,
    focal: focal.ember,
    focalText: ground.ink,
    tint: support.clay,
    duotoneShadow: ground.charcoal,
    duotoneHighlight: support.clay,
  },
  {
    id: "field",
    name: "Field",
    description: "Ink with sage and clay: editorial, for stories and quotes.",
    isLight: false,
    ground: ground.ink,
    surface: ground.charcoal,
    headline: neutrals.bone,
    body: neutrals.stone,
    support: support.sage,
    focal: focal.gold,
    focalText: ground.ink,
    tint: support.sage,
    duotoneShadow: ground.ink,
    duotoneHighlight: support.sage,
  },
  {
    id: "daylight",
    name: "Daylight",
    description: "Bright white with ink type and an ember focal. Fresh and airy.",
    isLight: true,
    ground: neutrals.white,
    surface: neutrals.white,
    headline: ground.ink,
    body: neutrals.graphite,
    support: ground.teal,
    focal: focal.ember,
    focalText: ground.ink,
    tint: support.tide,
    duotoneShadow: ground.deepTeal,
    duotoneHighlight: neutrals.white,
  },
  {
    id: "mineral",
    name: "Mineral",
    description: "Pale tide ground, deep teal type and an ink focal with gold lettering.",
    isLight: true,
    ground: neutrals.mist,
    surface: neutrals.white,
    headline: ground.deepTeal,
    body: neutrals.graphite,
    support: ground.teal,
    focal: ground.ink,
    focalText: focal.gold,
    tint: support.tide,
    duotoneShadow: ground.deepTeal,
    duotoneHighlight: neutrals.mist,
  },
];

export function getPreset(id: PalettePresetId): GraphicsPalettePreset {
  return PALETTE_PRESETS.find((preset) => preset.id === id) ?? PALETTE_PRESETS[0];
}

export function contrastRatio(foreground: string, background: string): number {
  const fg = parse(foreground);
  const bg = parse(background);
  if (!fg || !bg) return 1;
  return Number(wcagContrast(fg, bg).toFixed(2));
}

/** Text must reach 4.5:1 on both the ground and the raised surface; the focal fill must stand 3:1 off the ground. */
export function checkPresetContrast(preset: GraphicsPalettePreset) {
  const worst = (color: string) => Math.min(contrastRatio(color, preset.ground), contrastRatio(color, preset.surface));
  const headlineRatio = worst(preset.headline);
  const bodyRatio = worst(preset.body);
  const supportRatio = worst(preset.support);
  const focalRatio = contrastRatio(preset.focal, preset.ground);
  const focalTextRatio = contrastRatio(preset.focalText, preset.focal);
  return {
    headlineRatio,
    bodyRatio,
    supportRatio,
    focalRatio,
    focalTextRatio,
    passesAA: headlineRatio >= 4.5 && bodyRatio >= 4.5 && supportRatio >= 4.5 && focalRatio >= 3.0 && focalTextRatio >= 4.5,
  };
}

/** Appends an alpha channel to a 6-digit hex colour. */
export function withAlpha(hex: string, alpha: number): string {
  const channel = Math.round(Math.min(1, Math.max(0, alpha)) * 255).toString(16).padStart(2, "0");
  return `${hex}${channel}`;
}

export function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

export function buildDuotoneMatrix(shadowHex: string, highlightHex: string): string {
  const [sr, sg, sb] = hexToRgb01(shadowHex);
  const [hr, hg, hb] = hexToRgb01(highlightHex);
  const rRow = `${(hr - sr).toFixed(3)} 0 0 0 ${sr.toFixed(3)}`;
  const gRow = `${(hg - sg).toFixed(3)} 0 0 0 ${sg.toFixed(3)}`;
  const bRow = `${(hb - sb).toFixed(3)} 0 0 0 ${sb.toFixed(3)}`;
  return `${rRow} ${gRow} ${bRow} 0 0 0 1 0`;
}
