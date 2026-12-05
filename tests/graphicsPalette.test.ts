import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { checkPresetContrast, GRAPHICS_PALETTE, PALETTE_PRESETS } from "../src/lib/graphics/palette";
import { EXPORT_SIZES, getExportBudgetKb, getExportSize } from "../src/lib/graphics/export";

describe("Graphics palette contrast & export budgets", () => {
  it("passes WCAG AA for every palette preset: text 4.5:1 on ground and surface, focal 3:1 off the ground", () => {
    for (const preset of PALETTE_PRESETS) {
      const result = checkPresetContrast(preset);
      expect(result.headlineRatio, `${preset.name} headline`).toBeGreaterThanOrEqual(4.5);
      expect(result.bodyRatio, `${preset.name} body`).toBeGreaterThanOrEqual(4.5);
      expect(result.supportRatio, `${preset.name} support`).toBeGreaterThanOrEqual(4.5);
      expect(result.focalRatio, `${preset.name} focal`).toBeGreaterThanOrEqual(3.0);
      expect(result.focalTextRatio, `${preset.name} focal text`).toBeGreaterThanOrEqual(4.5);
      expect(result.passesAA, `${preset.name} AA`).toBe(true);
    }
  });

  it("offers light and dark colour sets", () => {
    expect(PALETTE_PRESETS.some((preset) => preset.isLight)).toBe(true);
    expect(PALETTE_PRESETS.some((preset) => !preset.isLight)).toBe(true);
  });

  it("keeps scripts/graphics-palette.json in sync with GRAPHICS_PALETTE", () => {
    const json = JSON.parse(readFileSync("scripts/graphics-palette.json", "utf8"));
    expect(json).toEqual(GRAPHICS_PALETTE);
  });

  it("selects 200 KB budget for email banners and 400/800 KB for link previews and social", () => {
    expect(getExportBudgetKb("email-wide")).toBe(200);
    expect(getExportBudgetKb("email-card")).toBe(200);
    expect(getExportBudgetKb("og")).toBe(400);
    expect(getExportBudgetKb("ig-post")).toBe(800);
    expect(getExportBudgetKb("ig-square")).toBe(800);
    expect(getExportBudgetKb("ig-story")).toBe(800);
  });

  it("exports social sizes at the exact platform size and screen banners at double size", () => {
    expect(getExportSize("ig-post")).toMatchObject({ width: 1080, height: 1350, scale: 1 });
    expect(getExportSize("ig-story")).toMatchObject({ width: 1080, height: 1920, scale: 1 });
    for (const size of EXPORT_SIZES.filter((item) => item.group !== "Social")) expect(size.scale).toBe(2);
  });
});
