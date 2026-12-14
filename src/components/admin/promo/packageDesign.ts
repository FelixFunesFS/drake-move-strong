import type { PalettePresetId } from "@/lib/graphics/palette";
import { createSlide, PROMO_TEMPLATES, type PhotoTreatmentId, type PromoSlide } from "./types";

export interface IncomingPost {
  suggested_template: string;
  headline: string;
  detail: string;
  cta: string;
  presetId?: PalettePresetId;
  treatment?: PhotoTreatmentId;
}

export const STYLE_TREATMENTS: Partial<Record<PalettePresetId, PhotoTreatmentId>> = {
  "raw-charcoal": "natural", "clean-studio": "natural", "deep-teal": "cinematic", "voltage-gold": "cinematic",
};

/** One selection policy for the generated preview, download and editable handoff. */
export function packageDesign(goal: string, index: number): { template: string; presetId: PalettePresetId; treatment: PhotoTreatmentId } {
  const options: Record<string, { layouts: string[]; presets: PalettePresetId[] }> = {
    conversion: { layouts: ["floating-card", "technical-spec", "editorial-cover"], presets: ["voltage-gold", "deep-teal", "raw-charcoal"] },
    awareness: { layouts: ["editorial-cover", "type-interlock", "duo-frame"], presets: ["raw-charcoal", "deep-teal", "clean-studio"] },
    education: { layouts: ["technical-spec", "editorial-cover"], presets: ["clean-studio", "raw-charcoal"] },
    community: { layouts: ["editorial-cover", "duo-frame", "technical-spec"], presets: ["deep-teal", "clean-studio", "raw-charcoal"] },
    retention: { layouts: ["technical-spec", "editorial-cover", "floating-card"], presets: ["clean-studio", "deep-teal", "raw-charcoal"] },
  };
  const selected = options[goal] ?? options.awareness;
  const at = Math.abs(Math.trunc(index));
  const presetId = selected.presets[at % selected.presets.length];
  return { template: selected.layouts[at % selected.layouts.length], presetId, treatment: STYLE_TREATMENTS[presetId] ?? "natural" };
}

export function postToSlide(post: IncomingPost, photo: string, photo2 = photo): PromoSlide {
  const template = PROMO_TEMPLATES.find((item) => item.id === post.suggested_template)?.id ?? "editorial-cover";
  return createSlide(template, photo, photo2, {
    headline: post.headline, subtitle: post.detail,
    focal: post.cta.replace(/\s*[→>]+\s*$/, "").slice(0, 24),
    kicker: "DRAKE FITNESS · CHARLESTON", footer: "drake.fitness · Sign up and show up",
    ...(post.presetId ? { presetId: post.presetId } : {}),
    ...(post.treatment ? { treatment: post.treatment } : {}),
  });
}