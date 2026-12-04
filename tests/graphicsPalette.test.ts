import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  checkPresetContrast,
  GRAPHICS_PALETTE,
  PALETTE_PRESETS,
} from "../src/lib/graphics/palette";
import { getExportBudgetKb } from "../src/lib/graphics/export";

describe("Graphics palette contrast & export budgets", () => {
  it("passes WCAG AA contrast for every palette preset", () => {
    for (const preset of PALETTE_PRESETS) {
      const result = checkPresetContrast(preset);
      expect(result.headlineRatio, `${preset.name} headline contrast`).toBeGreaterThanOrEqual(4.5);
      expect(result.focalRatio, `${preset.name} focal contrast`).toBeGreaterThanOrEqual(3.0);
      expect(result.passesAA, `${preset.name} AA`).toBe(true);
    }
  });

  it("keeps scripts/graphics-palette.json in sync with GRAPHICS_PALETTE", () => {
    const json = JSON.parse(readFileSync("scripts/graphics-palette.json", "utf8"));
    expect(json).toEqual(GRAPHICS_PALETTE);
  });

  it("selects 200 KB budget for email banners and 400/800 KB for social", () => {
    expect(getExportBudgetKb("email-wide")).toBe(200);
    expect(getExportBudgetKb("email-card")).toBe(200);
    expect(getExportBudgetKb("og")).toBe(400);
    expect(getExportBudgetKb("ig-post")).toBe(800);
    expect(getExportBudgetKb("ig-story")).toBe(800);
  });
});