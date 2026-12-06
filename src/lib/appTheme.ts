import { GRAPHICS_PALETTE } from "@/lib/graphics/tokens";

export const APP_THEME_STORAGE_KEY = "drake-app-theme";

export type AppThemeMode = "light" | "dark";

export interface AppSurfacePalette {
  ground: string;
  surface1: string;
  surface2: string;
  muted: string;
  overlay: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  /** Edge of form fields and outline buttons: at least 3:1 against the surfaces they sit on. */
  input: string;
  /** Fourth brand colour (mineral tide): progress, indicators and decorative accents, never body text. */
  tide: string;
  /** Prompt text inside an empty field: clearly lighter than a typed value, still AA on every surface. */
  placeholder: string;
  /** Tinted tide surface for selected, hovered and grouped items, with its text colour. */
  highlight: string;
  highlightForeground: string;
  primary: string;
  primaryForeground: string;
  link: string;
  focal: string;
  focalForeground: string;
  /** Gold-family emphasis for text and icons: stays readable on every app surface. */
  focalStrong: string;
  urgency: string;
  urgencyForeground: string;
  success: string;
  successForeground: string;
  warning: string;
  warningForeground: string;
  danger: string;
  dangerForeground: string;
  info: string;
  infoForeground: string;
  ring: string;
}

export const APP_THEME_PALETTES: Record<"light" | "dark", AppSurfacePalette> = {
  light: {
    ground: "#F4F7F7",
    surface1: "#FFFFFF",
    surface2: "#F0F5F5",
    muted: "#EBF1F1",
    overlay: "#FFFFFF",
    textPrimary: GRAPHICS_PALETTE.ground.ink,
    textSecondary: "#4A5555",
    placeholder: "#5F6D6D",
    border: "#DCE5E5",
    input: "#7E9191",
    tide: "#3A9296",
    highlight: "#DFEFEF",
    highlightForeground: GRAPHICS_PALETTE.ground.deepTeal,
    primary: GRAPHICS_PALETTE.ground.deepTeal,
    primaryForeground: "#FFFFFF",
    link: GRAPHICS_PALETTE.ground.teal,
    focal: GRAPHICS_PALETTE.focal.gold,
    focalForeground: GRAPHICS_PALETTE.ground.ink,
    focalStrong: "#915507",
    urgency: "#B4501F",
    urgencyForeground: "#FFFFFF",
    success: "#0F6C56",
    successForeground: "#FFFFFF",
    warning: "#915507",
    warningForeground: "#FFFFFF",
    danger: "#C52020",
    dangerForeground: "#FFFFFF",
    info: GRAPHICS_PALETTE.ground.teal,
    infoForeground: "#FFFFFF",
    ring: GRAPHICS_PALETTE.ground.deepTeal,
  },
  dark: {
    ground: GRAPHICS_PALETTE.ground.ink,
    surface1: GRAPHICS_PALETTE.ground.charcoal,
    surface2: "#222828",
    muted: "#222828",
    overlay: "#2A3131",
    textPrimary: GRAPHICS_PALETTE.neutrals.bone,
    textSecondary: GRAPHICS_PALETTE.neutrals.stone,
    placeholder: "#A39C8F",
    border: "#2F3737",
    input: "#6B7777",
    tide: GRAPHICS_PALETTE.support.tide,
    highlight: "#1B3436",
    highlightForeground: "#A5DADB",
    primary: GRAPHICS_PALETTE.support.tide,
    primaryForeground: GRAPHICS_PALETTE.ground.ink,
    link: "#6FC0C1",
    focal: GRAPHICS_PALETTE.focal.gold,
    focalForeground: GRAPHICS_PALETTE.ground.ink,
    focalStrong: GRAPHICS_PALETTE.focal.gold,
    urgency: "#E07A45",
    urgencyForeground: GRAPHICS_PALETTE.ground.ink,
    success: "#37BE9E",
    successForeground: GRAPHICS_PALETTE.ground.ink,
    warning: GRAPHICS_PALETTE.focal.gold,
    warningForeground: GRAPHICS_PALETTE.ground.ink,
    danger: "#EC6565",
    dangerForeground: GRAPHICS_PALETTE.ground.ink,
    info: "#6FC0C1",
    infoForeground: GRAPHICS_PALETTE.ground.ink,
    ring: GRAPHICS_PALETTE.focal.gold,
  },
};

export const APP_SUPPORT_ACCENTS = {
  sage: GRAPHICS_PALETTE.support.sage,
  clay: GRAPHICS_PALETTE.support.clay,
  tide: GRAPHICS_PALETTE.support.tide,
} as const;