import { GRAPHICS_PALETTE } from "@/lib/graphics/tokens";

export const APP_THEME_STORAGE_KEY = "drake-app-theme";

export type AppThemeMode = "light" | "dark" | "system";

export interface AppSurfacePalette {
  ground: string;
  surface1: string;
  surface2: string;
  muted: string;
  overlay: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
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
    ground: GRAPHICS_PALETTE.neutrals.bone,
    surface1: "#FFFFFF",
    surface2: "#FBF8F3",
    muted: "#EFE9DF",
    overlay: "#FFFFFF",
    textPrimary: GRAPHICS_PALETTE.ground.ink,
    textSecondary: "#4A5555",
    border: "#E2DBCF",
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
    border: "#2F3737",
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