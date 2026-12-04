import type { ExportSizeId } from "@/lib/graphics/export";
import type { PalettePresetId } from "@/lib/graphics/palette";

export type PromoTemplateId =
  | "intro-offer"
  | "class-highlight"
  | "announcement"
  | "price-offer"
  | "quote"
  | "event";

export type PhotoTreatmentId =
  | "cinematic"
  | "duotone-teal"
  | "duotone-clay"
  | "mask-left"
  | "mask-bottom";

export interface PromoConfig {
  template: PromoTemplateId;
  presetId: PalettePresetId;
  sizeId: ExportSizeId;
  treatment: PhotoTreatmentId;
  photoIndex: number;
  kicker: string;
  headline: string;
  subtitle: string;
  focalBadge: string;
  priceOrStat: string;
  footerNote: string;
}

export interface PromoTemplateMeta {
  id: PromoTemplateId;
  label: string;
  defaults: Partial<PromoConfig>;
}

export const PROMO_TEMPLATES: PromoTemplateMeta[] = [
  {
    id: "intro-offer",
    label: "Intro Offer",
    defaults: {
      presetId: "studio-night",
      treatment: "mask-left",
      kicker: "WEST ASHLEY · CHARLESTON",
      headline: "2-CLASS INTRO EXPERIENCE",
      subtitle: "Small-group strength & mobility coaching built for real bodies.",
      focalBadge: "FREE INTRO",
      priceOrStat: "$0",
      footerNote: "drake.fitness/intro · Sign up and show up",
    },
  },
  {
    id: "class-highlight",
    label: "Class Highlight",
    defaults: {
      presetId: "tide",
      treatment: "cinematic",
      kicker: "STRENGTH & MOBILITY",
      headline: "KETTLEBELL FOUNDATIONS",
      subtitle: "Master the swing, goblet squat, and Turkish get-up with hands-on coaching.",
      focalBadge: "MAX 12 IN STUDIO",
      priceOrStat: "60 MIN",
      footerNote: "95 Tall Oak Ave, Suite 102 · Charleston, SC",
    },
  },
  {
    id: "announcement",
    label: "Announcement",
    defaults: {
      presetId: "classic-brand",
      treatment: "mask-bottom",
      kicker: "STUDIO UPDATE",
      headline: "NEW MORNING SESSIONS",
      subtitle: "Additional 6:00 AM and 7:15 AM classes now open on the schedule.",
      focalBadge: "NOW OPEN",
      priceOrStat: "MON–FRI",
      footerNote: "Book inside the Drake Fitness member app",
    },
  },
  {
    id: "price-offer",
    label: "Price / Offer",
    defaults: {
      presetId: "ember-offer",
      treatment: "duotone-clay",
      kicker: "FIRST MONTH UNLIMITED",
      headline: "50% OFF YOUR FIRST MONTH",
      subtitle: "Unlimited studio & Zoom classes after your 2-Class Intro Experience.",
      focalBadge: "$125 FIRST MONTH",
      priceOrStat: "$125",
      footerNote: "Normally $250/mo · No long-term contract",
    },
  },
  {
    id: "quote",
    label: "Quote / Testimonial",
    defaults: {
      presetId: "field",
      treatment: "duotone-teal",
      kicker: "MEMBER STORY",
      headline: "“MY BACK PAIN DISAPPEARED IN SIX WEEKS.”",
      subtitle: "Consistent mobility work and smart kettlebell coaching changed how I move every day.",
      focalBadge: "CHARLESTON MEMBER",
      priceOrStat: "4+ YEARS",
      footerNote: "Drake Fitness · Strength. Mobility. Longevity.",
    },
  },
  {
    id: "event",
    label: "Event",
    defaults: {
      presetId: "studio-night",
      treatment: "cinematic",
      kicker: "FIRST SATURDAY · 9:00 AM",
      headline: "COMMUNITY STRENGTH CLASS",
      subtitle: "Bring a friend for a free 60-minute mobility and kettlebell session.",
      focalBadge: "FREE COMMUNITY CLASS",
      priceOrStat: "9:00 AM",
      footerNote: "95 Tall Oak Ave, Suite 102 · Reserve your spot",
    },
  },
];

export const PHOTO_TREATMENTS: { id: PhotoTreatmentId; label: string }[] = [
  { id: "cinematic", label: "Cinematic Grade" },
  { id: "mask-left", label: "Left Mask" },
  { id: "mask-bottom", label: "Bottom Mask" },
  { id: "duotone-teal", label: "Duotone Ink→Teal" },
  { id: "duotone-clay", label: "Duotone Ink→Clay" },
];

export const DEFAULT_PROMO_CONFIG: PromoConfig = {
  template: "intro-offer",
  presetId: "studio-night",
  sizeId: "email-card",
  treatment: "mask-left",
  photoIndex: 0,
  kicker: "WEST ASHLEY · CHARLESTON",
  headline: "2-CLASS INTRO EXPERIENCE",
  subtitle: "Small-group strength & mobility coaching built for real bodies.",
  focalBadge: "FREE INTRO",
  priceOrStat: "$0",
  footerNote: "drake.fitness/intro · Sign up and show up",
};