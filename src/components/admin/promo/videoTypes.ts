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

export type WorkoutWords = { recipe: VideoRecipeId; headline: string; support: string; kicker: string; specs: string };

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
  transition: "cut" | "dip" | "push" | "zoom" | "wipe" | "shutter";
  closing: "minimal" | "stamp" | "split" | "plaque" | "loop";
  motion: boolean;
  specs: string;
  textEffect: "snap" | "stagger" | "wipe";
  overlay: "glass" | "outline" | "clean";
  impactAudio: boolean;
  cameraDrift: boolean;
  technicalHud: boolean;
  workoutBase?: WorkoutWords | null;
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
  closing: "stamp",
  motion: true,
  specs: "",
  textEffect: "stagger",
  overlay: "glass",
  impactAudio: false,
  cameraDrift: true,
  technicalHud: false,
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
    transition: oneOf(value.transition, ["cut", "dip", "push", "zoom", "wipe", "shutter"] as const, "dip"),
    motion: typeof value.motion === "boolean" ? value.motion : true,
    closing: oneOf(value.closing, ["minimal", "stamp", "split", "plaque", "loop"] as const, "stamp"),
    specs: text(value.specs, "", 240),
    textEffect: oneOf(value.textEffect, ["snap", "stagger", "wipe"] as const, "stagger"),
    overlay: oneOf(value.overlay, ["glass", "outline", "clean"] as const, "glass"),
    impactAudio: typeof value.impactAudio === "boolean" ? value.impactAudio : false,
    cameraDrift: typeof value.cameraDrift === "boolean" ? value.cameraDrift : true,
    technicalHud: typeof value.technicalHud === "boolean" ? value.technicalHud : false,
    workoutBase: value.workoutBase && typeof value.workoutBase === "object" ? {
      recipe: oneOf(value.workoutBase.recipe, VIDEO_RECIPES.map(item => item.id), "floor-pulse"),
      headline: text(value.workoutBase.headline, "", 90), support: text(value.workoutBase.support, "", 150),
      kicker: text(value.workoutBase.kicker, "", 52), specs: text(value.workoutBase.specs, "", 240),
    } : null,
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

export const CUT_DESIGN_KEYS = ["recipe", "kicker", "headline", "support", "specs", "textEffect", "overlay", "transition", "motion", "presetId", "cameraDrift", "technicalHud", "workoutBase"] as const;
export type CutDesign = Pick<VideoDesign, (typeof CUT_DESIGN_KEYS)[number]>;
export interface VideoCut { id: string; start: number; end: number; cutId?: string; design?: Partial<CutDesign> }

/** Cut overrides never change the reel clock, audio or single closing. */
export function resolveCutDesign(design: VideoDesign, cut?: VideoCut): VideoDesign {
  return { ...design, ...cut?.design };
}

/** Choose once on click, never during rendering, so preview and export stay identical. */
export function randomizeVideoEffects(cuts: VideoCut[], design: VideoDesign, index: number, all = false, random = Math.random): VideoCut[] {
  const choose = <T extends string>(options: readonly T[], current: T, previous?: T): T => {
    const candidates = options.filter(value => value !== current && value !== previous);
    const pool = candidates.length ? candidates : options.filter(value => value !== current);
    return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  };
  let previous: VideoDesign | undefined;
  return cuts.map((cut, i) => {
    const current = resolveCutDesign(design, cut);
    if (!all && i !== index) { previous = current; return cut; }
    const effects = {
      transition: choose(["dip", "push", "zoom", "wipe", "shutter"] as const, current.transition, previous?.transition),
      textEffect: choose(["stagger", "snap", "wipe"] as const, current.textEffect, previous?.textEffect),
      overlay: choose(["glass", "outline", "clean"] as const, current.overlay, previous?.overlay),
      motion: true,
    };
    previous = { ...current, ...effects };
    return { ...cut, design: { ...cut.design, ...effects } };
  });
}

export function editCutDesign(cuts: VideoCut[], index: number, patch: Partial<CutDesign>, all = false): VideoCut[] {
  return cuts.map((cut, i) => {
    if (!all) return i === index ? { ...cut, design: { ...cut.design, ...patch } } : cut;
    const overrides = { ...cut.design };
    for (const key of Object.keys(patch)) delete overrides[key];
    return { ...cut, design: overrides };
  });
}

export function cutMotionTime(globalTime: number, localTime?: number) {
  return Math.max(0, localTime ?? globalTime);
}

/** Random windows never overlap the supplied selections. Exhaustion returns fewer cuts, not duplicates. */
export function freshVideoCuts(id: string, duration: number, count = 3, preferredLength = 5, used: VideoCut[] = [], random = Math.random): VideoCut[] {
  const safe = Math.max(0, duration);
  const minimum = Math.min(2, safe);
  if (!safe) return [];
  let gaps = [{ start: 0, end: safe }];
  for (const cut of used.filter(cut => cut.id === id).sort((a, b) => a.start - b.start)) {
    gaps = gaps.flatMap(gap => cut.end <= gap.start || cut.start >= gap.end ? [gap] : [
      { start: gap.start, end: Math.max(gap.start, cut.start) },
      { start: Math.min(gap.end, cut.end), end: gap.end },
    ]).filter(gap => gap.end - gap.start >= minimum);
  }
  const result: VideoCut[] = [];
  for (let i = 0; i < Math.min(MAX_MONTAGE_CLIPS, count); i++) {
    const available = gaps.filter(gap => gap.end - gap.start >= minimum);
    if (!available.length) break;
    // Prefer roomy gaps, but vary both the start and duration on every refresh.
    const weight = available.reduce((sum, gap) => sum + gap.end - gap.start, 0);
    let choice = random() * weight;
    const gap = available.find(gap => { choice -= gap.end - gap.start; return choice <= 0; }) ?? available[available.length - 1];
    const length = Math.min(gap.end - gap.start, Math.max(minimum, preferredLength * (0.75 + random() * 0.5)));
    const start = gap.start + random() * Math.max(0, gap.end - gap.start - length);
    const cut = { id, cutId: crypto.randomUUID(), start, end: start + length };
    result.push(cut);
    gaps = gaps.flatMap(item => item !== gap ? [item] : [{ start: gap.start, end: start }, { start: cut.end, end: gap.end }]);
  }
  return result;
}

export function sliceVideoSource(id: string, duration: number, count = 3): VideoCut[] {
  return freshVideoCuts(id, duration, count, Math.min(5, duration / Math.max(1, count)));
}

/** Ranked visual activity is a suggestion, not exercise recognition or a consent check. */
export function actionVideoCuts(id: string, duration: number, samples: { time: number; score: number }[], count: number, length: number, used: VideoCut[]): VideoCut[] {
  const result: VideoCut[] = [];
  if (count <= 0 || duration <= 0) return result;
  for (const sample of [...samples].sort((a, b) => b.score - a.score)) {
    const span = Math.min(duration, length);
    const start = Math.max(0, Math.min(duration - span, sample.time - span / 2));
    const cut = { id, cutId: crypto.randomUUID(), start, end: start + span };
    if ([...used, ...result].some(other => other.id === id && cut.start < other.end && cut.end > other.start)) continue;
    result.push(cut);
    if (result.length >= count) break;
  }
  return result;
}

/** Brief ground-colour transitions, not flashing white or overlapping audio. */
export function videoTransitionAmount(localTime: number, length: number, hasPrevious: boolean, hasNext: boolean) {
  const span = Math.min(0.18, length / 4);
  return Math.max(hasPrevious ? Math.max(0, 1 - localTime / span) : 0, hasNext ? Math.max(0, 1 - (length - localTime) / span) : 0);
}
export const MAX_MONTAGE_CLIPS = 8;
/** Refresh all occurrences of a source together, avoiding its previous reel windows. */
export function autoVideoCuts(sources: { id: string; duration: number }[], secondsPerClip = 5, used: VideoCut[] = []): VideoCut[] {
  const result: VideoCut[] = [];
  for (const source of sources.slice(0, MAX_MONTAGE_CLIPS)) {
    const next = freshVideoCuts(source.id, source.duration, 1, secondsPerClip, [...used, ...result]);
    if (next[0]) result.push(next[0]);
  }
  return result;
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

/** Capture pre-import words once; removal never changes trims, effects or source workouts. */
export function importVideoWorkout(design: VideoDesign, copy: Omit<WorkoutWords, "recipe">): Partial<CutDesign> {
  const { recipe, headline, support, kicker, specs } = design;
  return { ...copy, recipe: "workout-spec", workoutBase: design.workoutBase ?? { recipe, headline, support, kicker, specs } };
}
export function removeVideoWorkout(design: VideoDesign): Partial<CutDesign> {
  const base = design.workoutBase;
  return { ...(base ?? { ...pickRecipeCopy("floor-pulse"), recipe: "floor-pulse" as const }), specs: "", workoutBase: null };
}
