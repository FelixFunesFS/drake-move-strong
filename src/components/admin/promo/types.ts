import type { PalettePresetId } from "@/lib/graphics/palette";

export type PromoTemplateId =
  | "floating-card"
  | "type-interlock"
  | "duo-frame"
  | "offer-spotlight"
  | "quote-monolith"
  | "event-plate"
  | "schedule-board"
  | "technical-spec"
  | "editorial-cover";

export type PhotoTreatmentId = "natural" | "cinematic";

/** Older package drafts keep their content, but retired finishes never reappear. */
export function normalizePhotoTreatment(value: unknown): PhotoTreatmentId {
  return value === "natural" || value === "mono" ? "natural" : "cinematic";
}

export interface ScheduleRow {
  day: string;
  time: string;
  name: string;
  tag: string;
}

export type PromoField = "kicker" | "headline" | "subtitle" | "focal" | "stat" | "statLabel" | "footer" | "ghostWord";

/** One graphic. A carousel is a list of these sharing one export size. */
export interface PromoSlide extends Record<PromoField, string> {
  template: PromoTemplateId;
  presetId: PalettePresetId;
  treatment: PhotoTreatmentId;
  /** Photo sources (a bundled studio photo or an uploaded one). */
  photo: string;
  photo2: string;
  rows: ScheduleRow[];
}

export interface PromoFieldSpec {
  key: PromoField;
  /** What this field is called in this layout, in the owner's words. */
  label: string;
  hint: string;
  /** Length that still fits every size; longer text is shrunk and flagged. */
  max: number;
  wide?: boolean;
}

export interface PromoTemplateMeta {
  id: PromoTemplateId;
  label: string;
  /** When to reach for this layout. */
  bestFor: string;
  /** How the layout builds depth, in one line. */
  layers: string;
  photos: 0 | 1 | 2;
  usesRows?: boolean;
  fields: PromoFieldSpec[];
  defaults: Partial<PromoSlide>;
}

const kicker: PromoFieldSpec = { key: "kicker", label: "Small label", hint: "Sets the context above the headline: place, class type or date.", max: 34 };
const headline: PromoFieldSpec = { key: "headline", label: "Headline", hint: "The message in 2 to 5 words. Shorter reads bigger.", max: 38, wide: true };
const subtitle: PromoFieldSpec = { key: "subtitle", label: "Supporting line", hint: "One sentence. Hidden automatically on the smallest email banner.", max: 90, wide: true };
const footer: PromoFieldSpec = { key: "footer", label: "Signature line", hint: "Address, web link or a short promise. Sits beside the rule at the bottom.", max: 52, wide: true };
const focalPill: PromoFieldSpec = { key: "focal", label: "Focal badge", hint: "The one bright element. Keep it to 3 words so the eye lands here first.", max: 24 };
const quietChip: PromoFieldSpec = { key: "focal", label: "Outline tag", hint: "A quiet tag: the big number is already the focal point of this layout.", max: 24 };

export const PROMO_TEMPLATES: PromoTemplateMeta[] = [
  {
    id: "technical-spec", label: "Technical Spec", bestFor: "Movement cues, class details and challenge announcements.",
    layers: "An inset studio photo meets a precise numbered index, fine rules and an oversized headline.", photos: 1,
    fields: [kicker, headline, subtitle, focalPill, footer],
    defaults: { presetId: "clean-studio", treatment: "natural", kicker: "STRENGTH / MOBILITY", headline: "BUILD YOUR FOUNDATION", subtitle: "Small-group coaching. Deliberate movement. Strength that lasts.", focal: "SIGN UP & SHOW UP", footer: "drake.fitness · Charleston, SC" },
  },
  {
    id: "editorial-cover", label: "Editorial Cover", bestFor: "Coaching perspectives, studio news and community stories.",
    layers: "A wide masthead, inset full-height photo and a crisp editorial caption on a solid ground.", photos: 1,
    fields: [kicker, headline, subtitle, focalPill, footer],
    defaults: { presetId: "raw-charcoal", treatment: "natural", kicker: "THE STUDIO EDIT", headline: "STRONGER TOGETHER", subtitle: "A closer look at the people and practice behind Drake Fitness.", focal: "INSIDE THE STUDIO", footer: "drake.fitness · Strength. Mobility. Longevity." },
  },
  {
    id: "floating-card",
    label: "Floating Card",
    bestFor: "Intro offers, announcements and class highlights. The most versatile layout.",
    layers: "A frosted card floats over the seam between the photo and the colour field.",
    photos: 1,
    fields: [kicker, headline, subtitle, focalPill, footer],
    defaults: {
      presetId: "studio-night",
      treatment: "cinematic",
      kicker: "WEST ASHLEY · CHARLESTON",
      headline: "2-CLASS INTRO EXPERIENCE",
      subtitle: "Small-group strength and mobility coaching built for real bodies.",
      focal: "FREE INTRO",
      footer: "drake.fitness/intro · Sign up and show up",
    },
  },
  {
    id: "type-interlock",
    label: "Type Interlock",
    bestFor: "Brand moments and class names: one strong word and one strong photo.",
    layers: "A giant word runs behind the rectangular photo and continues across it as an outline.",
    photos: 1,
    fields: [
      { key: "ghostWord", label: "Giant background word", hint: "One short word, 4 to 8 letters, set huge behind the photo.", max: 9 },
      kicker, headline, subtitle, focalPill, footer,
    ],
    defaults: {
      presetId: "tide",
      treatment: "cinematic",
      ghostWord: "STRONG",
      kicker: "STRENGTH & MOBILITY",
      headline: "KETTLEBELL FOUNDATIONS",
      subtitle: "Master the swing, goblet squat and Turkish get-up with hands-on coaching.",
      focal: "MAX 12 IN STUDIO",
      footer: "95 Tall Oak Ave, Suite 102 · Charleston, SC",
    },
  },
  {
    id: "duo-frame",
    label: "Duo Frame",
    bestFor: "Community and behind-the-scenes posts that need a wide shot plus a detail.",
    layers: "A framed detail photo is pinned over the full-bleed scene, with film grain over both.",
    photos: 2,
    fields: [kicker, headline, subtitle, { ...focalPill, hint: "Pinned to the corner of the small photo. Keep it to 3 words." }, footer],
    defaults: {
      presetId: "field",
      treatment: "cinematic",
      kicker: "INSIDE THE STUDIO",
      headline: "COACHING YOU CAN FEEL",
      subtitle: "Every class is capped so your coach can watch every rep.",
      focal: "MAX 12 IN STUDIO",
      footer: "Drake Fitness · Strength. Mobility. Longevity.",
    },
  },
  {
    id: "offer-spotlight",
    label: "Offer Spotlight",
    bestFor: "Prices and limited offers, where one number has to be read first.",
    layers: "The price overlaps the photo edge inside thin concentric rings.",
    photos: 1,
    fields: [
      { key: "stat", label: "Big number", hint: "The price or number, as short as possible: $125, 50%, $0.", max: 5 },
      { key: "statLabel", label: "Note beside the number", hint: "What the number means: FIRST MONTH, OFF, TODAY.", max: 16 },
      kicker, { ...headline, max: 34 }, subtitle, quietChip, footer,
    ],
    defaults: {
      presetId: "ember-offer",
      treatment: "cinematic",
      stat: "$125",
      statLabel: "FIRST MONTH",
      kicker: "AFTER YOUR INTRO",
      headline: "50% OFF UNLIMITED",
      subtitle: "Unlimited studio and Zoom classes for your first month.",
      focal: "NORMALLY $250",
      footer: "No long-term contract · drake.fitness/pricing",
    },
  },
  {
    id: "quote-monolith",
    label: "Quote Monolith",
    bestFor: "Member reviews and proof. Words lead, the photo supports.",
    layers: "A tall photo slab with a proof chip overlapping its corner, beside the quote.",
    photos: 1,
    fields: [
      kicker,
      { key: "headline", label: "Quote", hint: "A real member's words, up to about 110 characters. Trim with … rather than rewording.", max: 110, wide: true },
      { key: "focal", label: "Who said it", hint: "First name and last initial, as on the Google review.", max: 22 },
      { key: "subtitle", label: "Detail under the name", hint: "Where the review is from, or what changed for them.", max: 48 },
      { key: "stat", label: "Proof number", hint: "A rating or count: 5.0, 31, 25+.", max: 5 },
      { key: "statLabel", label: "Proof label", hint: "What the number is: GOOGLE RATING, REVIEWS, YEARS.", max: 16 },
      footer,
    ],
    defaults: {
      presetId: "field",
      treatment: "cinematic",
      kicker: "MEMBER STORY",
      headline: "“I have had 3 lower back surgeries… they helped me get back to working out consistently.”",
      focal: "CAITLIN P.",
      subtitle: "Verified Google review",
      stat: "5.0",
      statLabel: "GOOGLE RATING",
      footer: "Drake Fitness · West Ashley, Charleston",
    },
  },
  {
    id: "event-plate",
    label: "Event Plate",
    bestFor: "Dated events: community class, workshops, holiday hours.",
    layers: "A date block breaks out of a frosted plate laid over the full photo.",
    photos: 1,
    fields: [
      { key: "stat", label: "Date block, large", hint: "Day or time: 06, SAT, 9AM.", max: 4 },
      { key: "statLabel", label: "Date block, small", hint: "The rest of the date: DEC, FIRST SAT.", max: 10 },
      kicker, { ...headline, max: 34 }, subtitle, quietChip, footer,
    ],
    defaults: {
      presetId: "studio-night",
      treatment: "cinematic",
      stat: "9AM",
      statLabel: "FIRST SAT",
      kicker: "FREE COMMUNITY CLASS",
      headline: "COMMUNITY STRENGTH CLASS",
      subtitle: "Bring a friend for a free 60-minute mobility and kettlebell session.",
      focal: "RESERVE YOUR SPOT",
      footer: "95 Tall Oak Ave, Suite 102 · Charleston, SC",
    },
  },
  {
    id: "schedule-board",
    label: "Schedule Board",
    bestFor: "This week's classes, pulled from the live schedule or typed by hand.",
    layers: "A raised timetable board overlaps a toned photo band.",
    photos: 1,
    usesRows: true,
    fields: [kicker, { ...headline, max: 22 }, subtitle, focalPill, footer],
    defaults: {
      presetId: "classic-brand",
      treatment: "cinematic",
      kicker: "WEST ASHLEY · CHARLESTON",
      headline: "THIS WEEK",
      subtitle: "Studio and Zoom classes. Sign up and show up.",
      focal: "BOOK IN THE APP",
      footer: "drake.fitness/schedule",
    },
  },
];

export const PHOTO_TREATMENTS: { id: PhotoTreatmentId; label: string; use: string }[] = [
  { id: "cinematic", label: "Cinematic", use: "Deeper contrast and a soft colour wash. Makes phone photos look shot on purpose." },
  { id: "natural", label: "Natural", use: "The photo as taken, lightly balanced. Best for bright, well-lit pictures." },
];

/** Typical week, used until the live schedule is loaded. */
export const SAMPLE_ROWS: ScheduleRow[] = [
  { day: "MON", time: "8:00 AM", name: "KB Strong", tag: "Studio" },
  { day: "MON", time: "11:00 AM", name: "KB Strong", tag: "Studio" },
  { day: "WED", time: "6:45 AM", name: "KB Strong", tag: "Studio" },
  { day: "WED", time: "8:00 AM", name: "KB Strong", tag: "Studio" },
  { day: "FRI", time: "8:00 AM", name: "KB Strong", tag: "Studio" },
  { day: "FRI", time: "11:00 AM", name: "KB Strong", tag: "Studio" },
];

export const MAX_SLIDES = 10;

export function getTemplate(id: string): PromoTemplateMeta {
  return PROMO_TEMPLATES.find((template) => template.id === id) ?? PROMO_TEMPLATES[0];
}

const EMPTY_TEXT: Record<PromoField, string> = { kicker: "", headline: "", subtitle: "", focal: "", stat: "", statLabel: "", footer: "", ghostWord: "" };

/** A fresh slide for a layout: its own sample copy and colours, with the chosen photos. */
export function createSlide(templateId: string, photo: string, photo2: string, overrides: Partial<PromoSlide> = {}): PromoSlide {
  const template = getTemplate(templateId);
  return {
    ...EMPTY_TEXT,
    template: template.id,
    presetId: "studio-night",
    photo,
    photo2,
    rows: SAMPLE_ROWS,
    ...template.defaults,
    ...overrides,
    treatment: normalizePhotoTreatment(overrides.treatment ?? template.defaults.treatment),
  };
}

/** "Mon 8:00 AM | KB Strong | Studio", one class per line. */
export function rowsToText(rows: ScheduleRow[]): string {
  return rows.map((row) => `${row.day} ${row.time} | ${row.name}${row.tag ? ` | ${row.tag}` : ""}`).join("\n");
}

export function textToRows(text: string): ScheduleRow[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 40)
    .map((line) => {
      const [when = "", name = "", tag = ""] = line.split("|").map((part) => part.trim());
      const [day = "", ...rest] = when.split(/\s+/);
      return { day: day.slice(0, 4).toUpperCase(), time: rest.join(" ").slice(0, 10), name: name.slice(0, 40), tag: tag.slice(0, 12) };
    });
}
