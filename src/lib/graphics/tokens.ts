/** Brand colour values only. Kept free of imports so app shells can read them without loading colour maths. */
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
