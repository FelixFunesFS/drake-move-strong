import { parse, wcagContrast } from "culori";

export const GRAPHICS_PALETTE = {
  ground: {
    ink: "#0F1414",
    charcoal: "#1A1A1A",
    deepTeal: "#0B4A52",
    teal: "#10757E",
  },
  neutrals: {
    bone: "#F4EFE6",
    stone: "#CFC7B8",
    slate: "#5E6B6B",
  },
  focal: {
    gold: "#F2B544",
    ember: "#D9622B",
  },
  support: {
    sage: "#8FA89A",
    clay: "#B7896A",
    tide: "#4FA3A5",
  },
} as const;

export type PalettePresetId =
  | "studio-night"
  | "tide"
  | "ember-offer"
  | "field"
  | "classic-brand";

export interface GraphicsPalettePreset {
  id: PalettePresetId;
  name: string;
  description: string;
  ground: string;
  surface: string;
  headline: string;
  body: string;
  support: string;
  focal: string;
  focalText: string;
  tint: string;
  duotoneShadow: string;
  duotoneHighlight: string;
}

export const PALETTE_PRESETS: GraphicsPalettePreset[] = [
  {
    id: "studio-night",
    name: "Studio Night",
    description: "Ink ground with gold focal and sage support",
    ground: GRAPHICS_PALETTE.ground.ink,
    surface: GRAPHICS_PALETTE.ground.charcoal,
    headline: GRAPHICS_PALETTE.neutrals.bone,
    body: GRAPHICS_PALETTE.neutrals.stone,
    support: GRAPHICS_PALETTE.support.sage,
    focal: GRAPHICS_PALETTE.focal.gold,
    focalText: GRAPHICS_PALETTE.ground.ink,
    tint: GRAPHICS_PALETTE.ground.deepTeal,
    duotoneShadow: GRAPHICS_PALETTE.ground.ink,
    duotoneHighlight: GRAPHICS_PALETTE.ground.teal,
  },
  {
    id: "tide",
    name: "Tide",
    description: "Deep teal ground with bone type and gold accent",
    ground: GRAPHICS_PALETTE.ground.deepTeal,
    surface: GRAPHICS_PALETTE.ground.ink,
    headline: GRAPHICS_PALETTE.neutrals.bone,
    body: GRAPHICS_PALETTE.neutrals.stone,
    support: GRAPHICS_PALETTE.support.tide,
    focal: GRAPHICS_PALETTE.focal.gold,
    focalText: GRAPHICS_PALETTE.ground.ink,
    tint: GRAPHICS_PALETTE.ground.teal,
    duotoneShadow: GRAPHICS_PALETTE.ground.ink,
    duotoneHighlight: GRAPHICS_PALETTE.support.tide,
  },
  {
    id: "ember-offer",
    name: "Ember Offer",
    description: "Charcoal ground with ember urgency focal and clay support",
    ground: GRAPHICS_PALETTE.ground.charcoal,
    surface: GRAPHICS_PALETTE.ground.ink,
    headline: GRAPHICS_PALETTE.neutrals.bone,
    body: GRAPHICS_PALETTE.neutrals.stone,
    support: GRAPHICS_PALETTE.support.clay,
    focal: GRAPHICS_PALETTE.focal.ember,
    focalText: GRAPHICS_PALETTE.neutrals.bone,
    tint: GRAPHICS_PALETTE.support.clay,
    duotoneShadow: GRAPHICS_PALETTE.ground.charcoal,
    duotoneHighlight: GRAPHICS_PALETTE.support.clay,
  },
  {
    id: "field",
    name: "Field",
    description: "Ink ground with sage and clay editorial tones",
    ground: GRAPHICS_PALETTE.ground.ink,
    surface: GRAPHICS_PALETTE.ground.charcoal,
    headline: GRAPHICS_PALETTE.neutrals.bone,
    body: GRAPHICS_PALETTE.neutrals.stone,
    support: GRAPHICS_PALETTE.support.sage,
    focal: GRAPHICS_PALETTE.focal.gold,
    focalText: GRAPHICS_PALETTE.ground.ink,
    tint: GRAPHICS_PALETTE.support.sage,
    duotoneShadow: GRAPHICS_PALETTE.ground.ink,
    duotoneHighlight: GRAPHICS_PALETTE.support.sage,
  },
  {
    id: "classic-brand",
    name: "Classic Brand",
    description: "Charcoal, deep teal and Drake gold",
    ground: GRAPHICS_PALETTE.ground.charcoal,
    surface: GRAPHICS_PALETTE.ground.deepTeal,
    headline: GRAPHICS_PALETTE.neutrals.bone,
    body: GRAPHICS_PALETTE.neutrals.stone,
    support: GRAPHICS_PALETTE.support.tide,
    focal: GRAPHICS_PALETTE.focal.gold,
    focalText: GRAPHICS_PALETTE.ground.ink,
    tint: GRAPHICS_PALETTE.ground.deepTeal,
    duotoneShadow: GRAPHICS_PALETTE.ground.charcoal,
    duotoneHighlight: GRAPHICS_PALETTE.ground.deepTeal,
  },
];

export function contrastRatio(foreground: string, background: string): number {
  const fg = parse(foreground);
  const bg = parse(background);
  if (!fg || !bg) return 1;
  return Number(wcagContrast(fg, bg).toFixed(2));
}

export function checkPresetContrast(preset: GraphicsPalettePreset) {
  const headlineRatio = contrastRatio(preset.headline, preset.ground);
  const focalRatio = contrastRatio(preset.focal, preset.ground);
  const focalTextRatio = contrastRatio(preset.focalText, preset.focal);
  return {
    headlineRatio,
    focalRatio,
    focalTextRatio,
    passesAA: headlineRatio >= 4.5 && focalRatio >= 3.0,
  };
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