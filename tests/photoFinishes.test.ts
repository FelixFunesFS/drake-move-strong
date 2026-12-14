import { describe, expect, it } from "bun:test";
import { PHOTO_TREATMENTS, PROMO_TEMPLATES, createSlide, normalizePhotoTreatment } from "../src/components/admin/promo/types";
import { STYLE_TREATMENTS, packageDesign } from "../src/components/admin/promo/packageDesign";

describe("Social Graphics colour photo finishes", () => {
  it("offers only Natural and Cinematic across layouts and packages", () => {
    expect(PHOTO_TREATMENTS.map(item => item.id).sort()).toEqual(["cinematic", "natural"]);
    for (const template of PROMO_TEMPLATES) expect(["natural", "cinematic"]).toContain(createSlide(template.id, "real.jpg", "detail.jpg").treatment);
    for (const value of Object.values(STYLE_TREATMENTS)) expect(["natural", "cinematic"]).toContain(value);
    for (const goal of ["conversion", "awareness", "education", "community", "retention"]) {
      for (let index = 0; index < 3; index++) expect(["natural", "cinematic"]).toContain(packageDesign(goal, index).treatment);
    }
  });
  it("converts retired finishes without losing existing words or photographs", () => {
    expect(normalizePhotoTreatment("mono")).toBe("natural");
    expect(normalizePhotoTreatment("duotone")).toBe("cinematic");
    const legacy = { headline: "REAL WORDS", treatment: "duotone" } as unknown as Parameters<typeof createSlide>[3];
    expect(createSlide("type-interlock", "real.jpg", "detail.jpg", legacy)).toMatchObject({ headline: "REAL WORDS", photo: "real.jpg", photo2: "detail.jpg", treatment: "cinematic" });
  });
});