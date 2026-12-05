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

    it(`${mode} mode: focus ring has >= 3:1 non-text contrast against ground and surface1`, () => {
      expect(contrastRatio(p.ring, p.ground)).toBeGreaterThanOrEqual(3.0);
      expect(contrastRatio(p.ring, p.surface1)).toBeGreaterThanOrEqual(3.0);
    });
  }
});