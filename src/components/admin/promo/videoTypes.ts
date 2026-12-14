import { PALETTE_PRESETS, type PalettePresetId } from "@/lib/graphics/palette";

export const VIDEO_FORMATS = [
  { id: "vertical", label: "Reel / Story", shortLabel: "Vertical", width: 1080, height: 1920, use: "Instagram Reels, Stories, TikTok and Shorts" },
  { id: "square", label: "Square post", shortLabel: "Square", width: 1080, height: 1080, use: "Instagram and Facebook feed posts" },
  { id: "wide", label: "Wide video", shortLabel: "Wide", width: 1920, height: 1080, use: "Website, YouTube and landscape screens" },
] as const;

export const VIDEO_RECIPES = [
  { id: "coach-cue", name: "Coach Cue", description: "A movement title with concise teaching cues.", kicker: "COACH’S CUE", headline: "OWN THE\nHIP HINGE", support: "Snap the hips · Keep the bell close · Stand tall", cta: "TRAIN WITH US" },
  { id: "floor-pulse", name: "Floor Pulse", description: "A bold studio story with kinetic type.", kicker: "DRAKE FITNESS · AVONDALE", headline: "MOVE BETTER.\nLIVE STRONGER.", support: "Coached strength. Small classes. Real community.", cta: "2 FREE CLASSES" },
  { id: "workout-spec", name: "On the Floor", description: "An editable workout showcase with movement and rep cards.", kicker: "ON THE FLOOR", headline: "TODAY’S WORKOUT", support: "", cta: "2 FREE CLASSES" },
  { id: "client-win", name: "Client Win", description: "A quieter quote or milestone treatment.", kicker: "STRONGER, TOGETHER", headline: "PROGRESS YOU\nCAN FEEL", support: "Celebrate the consistency behind the milestone.", cta: "JOIN THE COMMUNITY" },
] as const;

export type VideoFormatId = (typeof VIDEO_FORMATS)[number]["id"];
export type VideoRecipeId = (typeof VIDEO_RECIPES)[number]["id"];
export type VideoFraming = "fill" | "fit";

export interface VideoDesign {
  format: VideoFormatId;
  recipe: VideoRecipeId;
  presetId: PalettePresetId;
  kicker: string;
  headline: string;
  support: string;
  cta: string;
  trimStart: number;
  trimEnd: number;
  volume: number;
  muted: boolean;
  framing: VideoFraming;
  endCard: boolean;
  texture: boolean;
  transition: "cut" | "dip" | "push";
  motion: boolean;
  specs: string;
}

export const DEFAULT_VIDEO_DESIGN: VideoDesign = {
  format: "vertical",
  recipe: "floor-pulse",
  presetId: "deep-teal",
  ...pickRecipeCopy("floor-pulse"),
  trimStart: 0,
  trimEnd: 15,
  volume: 0.8,
  muted: false,
  framing: "fill",
  endCard: true,
  texture: true,
  transition: "dip",
  motion: true,
  specs: "",
};

export function pickRecipeCopy(recipe: VideoRecipeId) {
  const selected = VIDEO_RECIPES.find((item) => item.id === recipe) ?? VIDEO_RECIPES[1];
  return { kicker: selected.kicker, headline: selected.headline, support: selected.support, cta: selected.cta };
}

export function getVideoFormat(id: VideoFormatId) {
  return VIDEO_FORMATS.find((item) => item.id === id) ?? VIDEO_FORMATS[0];
}

const text = (value: unknown, fallback: string, max: number) => typeof value === "string" ? value.slice(0, max) : fallback;
const number = (value: unknown, fallback: number) => typeof value === "number" && Number.isFinite(value) ? value : fallback;
const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T => typeof value === "string" && options.includes(value as T) ? value as T : fallback;

/** Only design choices are restored. Private Drive IDs, object URLs and footage never enter local storage. */
export function normalizeVideoDesign(input: unknown): VideoDesign {
  const value = input && typeof input === "object" ? input as Partial<VideoDesign> : {};
  const presetIds = PALETTE_PRESETS.map((item) => item.id);
  return {
    format: oneOf(value.format, VIDEO_FORMATS.map((item) => item.id), DEFAULT_VIDEO_DESIGN.format),
    recipe: oneOf(value.recipe, VIDEO_RECIPES.map((item) => item.id), DEFAULT_VIDEO_DESIGN.recipe),
    presetId: oneOf(value.presetId, presetIds, DEFAULT_VIDEO_DESIGN.presetId),
    kicker: text(value.kicker, DEFAULT_VIDEO_DESIGN.kicker, 52),
    headline: text(value.headline, DEFAULT_VIDEO_DESIGN.headline, 90),
    support: text(value.support, DEFAULT_VIDEO_DESIGN.support, 150),
    cta: text(value.cta, DEFAULT_VIDEO_DESIGN.cta, 30),
    trimStart: Math.max(0, number(value.trimStart, 0)),
    trimEnd: Math.max(1, number(value.trimEnd, 15)),
    volume: Math.min(1, Math.max(0, number(value.volume, 0.8))),
    muted: typeof value.muted === "boolean" ? value.muted : false,
    framing: oneOf(value.framing, ["fill", "fit"] as const, "fill"),
    endCard: typeof value.endCard === "boolean" ? value.endCard : true,
    texture: typeof value.texture === "boolean" ? value.texture : true,
    transition: oneOf(value.transition, ["cut", "dip", "push"] as const, "dip"),
    motion: typeof value.motion === "boolean" ? value.motion : true,
    specs: text(value.specs, "", 240),
  };
}

export function clampVideoTrim(design: VideoDesign, sourceDuration: number): VideoDesign {
  const duration = Math.max(1, sourceDuration);
  const trimStart = Math.min(Math.max(0, design.trimStart), Math.max(0, duration - 2));
  const trimEnd = Math.min(duration, Math.max(trimStart + 2, design.trimEnd));
  return { ...design, trimStart, trimEnd };
}

export function selectedVideoSeconds(design: VideoDesign) {
  return Math.max(0, design.trimEnd - design.trimStart);
}

export function formatVideoTime(seconds: number) {
  const safe = Math.max(0, Math.round(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

export function preferredVideoMimeType(): { mimeType: string; extension: "mp4" | "webm" } | null {
  if (typeof MediaRecorder === "undefined") return null;
  // Safari's MP4 recorder uses H.264/AAC. Chromium can claim MP4 support while actually
  // writing VP9/Opus into the container, which social platforms may reject; use valid WebM there.
  const safari = typeof navigator !== "undefined" && /safari/i.test(navigator.userAgent) && !/chrome|chromium|android|edg/i.test(navigator.userAgent);
  const mp4 = [["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "mp4"], ["video/mp4", "mp4"]] as const;
  const webm = [["video/webm;codecs=vp9,opus", "webm"], ["video/webm;codecs=vp8,opus", "webm"], ["video/webm", "webm"]] as const;
  const choices = safari ? [...mp4, ...webm] : [...webm, ...mp4];
  const match = choices.find(([mimeType]) => MediaRecorder.isTypeSupported(mimeType));
  return match ? { mimeType: match[0], extension: match[1] } : null;
}

export interface VideoCut { id: string; start: number; end: number; cutId?: string }

/** Independent moments share a source ID, never a trim or resource lifecycle. */
export function sliceVideoSource(id: string, duration: number, count = 3): VideoCut[] {
  const safe = Math.max(0.1, duration);
  const total = Math.min(MAX_MONTAGE_CLIPS, Math.max(1, Math.floor(count)));
  const length = Math.min(3, safe / total);
  return Array.from({ length: total }, (_, i) => {
    const start = total === 1 ? 0 : (safe - length) * i / (total - 1);
    return { id, cutId: crypto.randomUUID(), start, end: start + length };
  });
}

/** Brief ground-colour transitions, not flashing white or overlapping audio. */
export function videoTransitionAmount(localTime: number, length: number, hasPrevious: boolean, hasNext: boolean) {
  const span = Math.min(0.18, length / 4);
  return Math.max(hasPrevious ? Math.max(0, 1 - localTime / span) : 0, hasNext ? Math.max(0, 1 - (length - localTime) / span) : 0);
}
export const MAX_MONTAGE_CLIPS = 8;
/** Evenly sample short sections of long footage; editing always retains the original source. */
export function autoVideoCuts(sources: { id: string; duration: number }[], secondsPerClip = 3): VideoCut[] {
  return sources.slice(0, MAX_MONTAGE_CLIPS).map(({ id, duration }, index, all) => {
    const length = Math.min(Math.max(0.1, duration), Math.max(1, secondsPerClip));
    const start = Math.max(0, duration - length) * (all.length > 1 ? index / (all.length - 1) : 0.35);
    return { id, start, end: start + length };
  });
}
export function montageSeconds(cuts: VideoCut[]) { return cuts.reduce((sum, cut) => sum + Math.max(0, cut.end - cut.start), 0); }
export function montagePosition(cuts: VideoCut[], seconds: number) {
  let offset = 0;
  for (let index = 0; index < cuts.length; index++) {
    const cut = cuts[index]; const length = Math.max(0, cut.end - cut.start);
    if (seconds < offset + length || index === cuts.length - 1) return { index, offset, sourceTime: cut.start + Math.min(length, Math.max(0, seconds - offset)) };
    offset += length;
  }
  return null;
}
