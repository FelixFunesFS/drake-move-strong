import { describe, expect, it } from "vitest";
import { APP_THEME_PALETTES } from "../src/lib/appTheme";
import { contrastRatio } from "../src/lib/graphics/palette";

describe("PWA app shell light/dark WCAG 2.2 AA contrast", () => {
  for (const mode of ["light", "dark"] as const) {
    const p = APP_THEME_PALETTES[mode];

    it(`${mode} mode: primary and secondary text pass AA (>= 4.5:1) on ground, surface1, surface2, muted, and overlay`, () => {
      for (const surface of [p.ground, p.surface1, p.surface2, p.muted, p.overlay]) {
        expect(contrastRatio(p.textPrimary, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(p.textSecondary, surface)).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`${mode} mode: prompt text in an empty field passes AA (>= 4.5:1) and stays clearly lighter than a typed value`, () => {
      for (const surface of [p.ground, p.surface1, p.surface2, p.muted, p.overlay, p.highlight]) {
        expect(contrastRatio(p.placeholder, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(p.textPrimary, surface) / contrastRatio(p.placeholder, surface)).toBeGreaterThanOrEqual(2);
      }
    });

    it(`${mode} mode: links pass AA (>= 4.5:1) on ground and surface1`, () => {
      expect(contrastRatio(p.link, p.ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.link, p.surface1)).toBeGreaterThanOrEqual(4.5);
    });

    it(`${mode} mode: gold-family emphasis text and icons pass AA (>= 4.5:1) on every app surface`, () => {
      for (const surface of [p.ground, p.surface1, p.surface2, p.muted, p.overlay]) {
        expect(contrastRatio(p.focalStrong, surface)).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`${mode} mode: primary, focal, urgency, and status pairs pass AA (>= 4.5:1)`, () => {
      expect(contrastRatio(p.primaryForeground, p.primary)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.focalForeground, p.focal)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.urgencyForeground, p.urgency)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.successForeground, p.success)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.warningForeground, p.warning)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.dangerForeground, p.danger)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.infoForeground, p.info)).toBeGreaterThanOrEqual(4.5);
    });

    it(`${mode} mode: selected and hovered items stay readable on the tide highlight (>= 4.5:1)`, () => {
      expect(contrastRatio(p.highlightForeground, p.highlight)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.textPrimary, p.highlight)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.textSecondary, p.highlight)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.link, p.highlight)).toBeGreaterThanOrEqual(4.5);
    });

    it(`${mode} mode: field edges and the tide accent have >= 3:1 non-text contrast on ground and cards`, () => {
      for (const surface of [p.ground, p.surface1]) {
        expect(contrastRatio(p.input, surface)).toBeGreaterThanOrEqual(3.0);
        expect(contrastRatio(p.tide, surface)).toBeGreaterThanOrEqual(3.0);
      }
    });

    it(`${mode} mode: focus ring has >= 3:1 non-text contrast against ground and surface1`, () => {
      expect(contrastRatio(p.ring, p.ground)).toBeGreaterThanOrEqual(3.0);
      expect(contrastRatio(p.ring, p.surface1)).toBeGreaterThanOrEqual(3.0);
    });
  }

  it("light mode is a bright, cool white: no warm cast on the ground and white cards above it", () => {
    const { ground, surface1 } = APP_THEME_PALETTES.light;
    const [r, , b] = [1, 3, 5].map((i) => parseInt(ground.slice(i, i + 2), 16));
    expect(b).toBeGreaterThanOrEqual(r);
    expect(surface1).toBe("#FFFFFF");
    expect(contrastRatio(ground, "#FFFFFF")).toBeLessThan(1.12);
  });
});