import { describe, expect, it } from "vitest";
import { packageDesign, postToSlide } from "../src/components/admin/promo/packageDesign";
import { getPreset, REFRESH_PRESETS, checkPresetContrast } from "../src/lib/graphics/palette";

describe("Curated content-package designs", () => {
  it("provides four readable refresh styles including a cool-white light style", () => {
    expect(REFRESH_PRESETS).toHaveLength(4);
    expect(getPreset("clean-studio").ground).toBe("#FFFFFF");
    for (const preset of REFRESH_PRESETS) expect(checkPresetContrast(preset).passesAA).toBe(true);
  });
  it("uses Technical Spec for education and Editorial Cover for community stories", () => {
    expect(packageDesign("education", 0)).toEqual({ template: "technical-spec", presetId: "clean-studio", treatment: "natural" });
    expect(packageDesign("community", 0).template).toBe("editorial-cover");
  });
  it("refreshes presentation without changing the words or real studio photo", () => {
    const post = { suggested_template: "technical-spec", headline: "STRONGER TOGETHER", detail: "Practice with your coach.", cta: "JOIN US →", presetId: "clean-studio" as const, treatment: "natural" as const };
    const first = postToSlide(post, "studio.jpg");
    const next = packageDesign("education", 1);
    const second = postToSlide({ ...post, suggested_template: next.template, presetId: next.presetId, treatment: next.treatment }, "studio.jpg");
    expect(second.template).not.toBe(first.template);
    expect([second.headline, second.subtitle, second.focal, second.photo]).toEqual(["STRONGER TOGETHER", "Practice with your coach.", "JOIN US", "studio.jpg"]);
  });
  it("keeps preview and editor presentation values on the same slide", () => {
    const slide = postToSlide({ suggested_template: "editorial-cover", headline: "STUDIO NEWS", detail: "A new chapter.", cta: "READ MORE", presetId: "raw-charcoal", treatment: "natural" }, "actual-studio.jpg");
    expect(slide).toMatchObject({ template: "editorial-cover", presetId: "raw-charcoal", treatment: "natural", headline: "STUDIO NEWS", subtitle: "A new chapter.", focal: "READ MORE", photo: "actual-studio.jpg" });
    expect(slide.footer).toContain("drake.fitness");
  });
});