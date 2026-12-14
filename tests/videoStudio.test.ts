import { describe, expect, it } from "bun:test";
import { PALETTE_PRESETS } from "../src/lib/graphics/palette";
import { wrapVideoText } from "../src/components/admin/promo/videoRenderer";
import {
  DEFAULT_VIDEO_DESIGN, VIDEO_FORMATS, VIDEO_RECIPES, clampVideoTrim, normalizeVideoDesign,
  freshVideoCuts, actionVideoCuts, sliceVideoSource, videoTransitionAmount, autoVideoCuts, montageSeconds, montagePosition, pickRecipeCopy, preferredVideoMimeType, selectedVideoSeconds,
} from "../src/components/admin/promo/videoTypes";


describe("Video Studio brand and editing rules", () => {
  it("offers white and near-black alongside every existing generated-media colour story", () => {
    const grounds = PALETTE_PRESETS.map((preset) => preset.ground);
    expect(grounds).toContain("#FFFFFF");
    expect(grounds).toContain("#0F1414");
    for (const preset of PALETTE_PRESETS) expect(normalizeVideoDesign({ presetId: preset.id }).presetId).toBe(preset.id);
  });

  it("keeps focused motion recipes and three practical aspect ratios", () => {
    expect(VIDEO_RECIPES.map((recipe) => recipe.id)).toEqual(["coach-cue", "floor-pulse", "workout-spec", "client-win"]);
    expect(VIDEO_FORMATS.map((format) => [format.width, format.height])).toEqual([[1080, 1920], [1080, 1080], [1920, 1080]]);
  });

  it("keeps edited words when only presentation choices are normalized", () => {
    const design = normalizeVideoDesign({ ...DEFAULT_VIDEO_DESIGN, presetId: "clean-studio", headline: "OUR ACTUAL HEADLINE", support: "A real studio note." });
    expect(design).toMatchObject({ presetId: "clean-studio", headline: "OUR ACTUAL HEADLINE", support: "A real studio note." });
    expect(pickRecipeCopy("coach-cue").headline).not.toBe(design.headline);
  });

  it("keeps a valid trim inside the available footage with at least two seconds selected", () => {
    const trimmed = clampVideoTrim({ ...DEFAULT_VIDEO_DESIGN, trimStart: 12, trimEnd: 40 }, 10);
    expect(trimmed.trimStart).toBe(8);
    expect(trimmed.trimEnd).toBe(10);
    expect(selectedVideoSeconds(trimmed)).toBe(2);
  });

  it("uses valid WebM on Chromium and H.264 MP4 first on Safari", () => {
    const media = Object.getOwnPropertyDescriptor(globalThis, "MediaRecorder");
    const nav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    const restore = (key: string, descriptor?: PropertyDescriptor) => {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    };
    try {
      Object.defineProperty(globalThis, "MediaRecorder", { value: { isTypeSupported: () => true }, configurable: true });
      Object.defineProperty(globalThis, "navigator", { value: { userAgent: "Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36" }, configurable: true });
      expect(preferredVideoMimeType()).toMatchObject({ extension: "webm", mimeType: "video/webm;codecs=vp9,opus" });
      Object.defineProperty(globalThis, "navigator", { value: { userAgent: "Mozilla/5.0 (Macintosh) Version/18.1 Safari/605.1.15" }, configurable: true });
      expect(preferredVideoMimeType()).toMatchObject({ extension: "mp4", mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2" });
    } finally {
      restore("MediaRecorder", media);
      restore("navigator", nav);
    }
  });

  it("wraps headlines without allowing unlimited lines over the footage", () => {
    const context = { measureText: (text: string) => ({ width: text.length * 10 }) } as CanvasRenderingContext2D;
    const lines = wrapVideoText(context, "ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE TEN", 150, 3);
    expect(lines).toHaveLength(3);
    expect(lines[2].endsWith("…")).toBe(true);
  });
});

 describe("Multi-clip reel cuts", () => {
  it("varies cut length and position while keeping sources intact", () => {
    const cuts = autoVideoCuts([{ id: "a", duration: 120 }, { id: "b", duration: 240 }, { id: "c", duration: 1 }]);
    expect(cuts).toHaveLength(3);
    expect(cuts[0].end - cuts[0].start).toBeGreaterThanOrEqual(3.75);
    expect(cuts[1].end - cuts[1].start).toBeLessThanOrEqual(6.25);
    expect(cuts[2]).toMatchObject({ id: "c", start: 0, end: 1 });
  });
  it("maps the continuous clock to the correct cut, including boundaries", () => {
    const cuts = [{ id: "a", start: 5, end: 8 }, { id: "b", start: 20, end: 23 }];
    expect(montagePosition(cuts, 2)).toEqual({ index: 0, offset: 0, sourceTime: 7 });
    expect(montagePosition(cuts, 3)).toEqual({ index: 1, offset: 3, sourceTime: 20 });
    expect(montagePosition(cuts, 8)).toEqual({ index: 1, offset: 3, sourceTime: 23 });
    expect(montagePosition([], 0)).toBeNull();
  });
  it("bounds a reel to eight sources and retains ordering", () => {
    const sources = Array.from({ length: 10 }, (_, i) => ({ id: String(i), duration: 60 }));
    expect(autoVideoCuts(sources).map((cut) => cut.id)).toEqual(["0", "1", "2", "3", "4", "5", "6", "7"]);
  });
 });


describe("Independent moments and restrained transitions", () => {
  it("samples three distinct moments from one long source without changing it", () => {
    const cuts = sliceVideoSource("one", 120);
    for (const cut of cuts) { expect(cut.start).toBeGreaterThanOrEqual(0); expect(cut.end).toBeLessThanOrEqual(120); }
    for (let i = 0; i < cuts.length; i++) for (let j = i + 1; j < cuts.length; j++) expect(cuts[i].end <= cuts[j].start || cuts[j].end <= cuts[i].start).toBe(true);
    expect(new Set(cuts.map(cut => cut.cutId)).size).toBe(3);
    expect(cuts).toHaveLength(3);
  });
  it("keeps three moments inside short footage", () => {
    for (const cut of sliceVideoSource("short", 2)) {
      expect(cut.start).toBeGreaterThanOrEqual(0); expect(cut.end).toBeLessThanOrEqual(2);
    }
  });
  it("transitions only at internal boundaries, not the opening or final frame", () => {
    expect(videoTransitionAmount(0, 3, false, true)).toBe(0);
    expect(videoTransitionAmount(0, 3, true, true)).toBe(1);
    expect(videoTransitionAmount(1.5, 3, true, true)).toBe(0);
    expect(videoTransitionAmount(3, 3, true, false)).toBe(0);
  });
  it("restores motion choices and defaults safely for older designs", () => {
    expect(normalizeVideoDesign({})).toMatchObject({ motion: true, transition: "dip", specs: "" });
    expect(normalizeVideoDesign({ motion: false, transition: "cut", specs: "3 × 5" })).toMatchObject({ motion: false, transition: "cut", specs: "3 × 5" });
  });
});


describe("Fresh source selection", () => {
  it("skips all used windows and does not clone a cut", () => {
    const used = [{ id: "a", start: 0, end: 10 }, { id: "a", start: 20, end: 30 }];
    const cuts = freshVideoCuts("a", 40, 2, 5, used, () => 0.5);
    expect(cuts).toHaveLength(2);
    for (const cut of cuts) for (const other of used) expect(cut.end <= other.start || cut.start >= other.end).toBe(true);
    expect(cuts[0].start).not.toBe(cuts[1].start);
  });
  it("does not reproduce windows after another shuffle", () => {
    const sources = [{ id: "a", duration: 120 }, { id: "a", duration: 120 }];
    const first = autoVideoCuts(sources);
    const next = autoVideoCuts(sources, 5, first);
    expect(next).toHaveLength(2);
    for (const cut of next) for (const other of first) expect(cut.end <= other.start || cut.start >= other.end).toBe(true);
  });
  it("reports exhaustion instead of repeating footage", () => {
    expect(freshVideoCuts("a", 10, 3, 5, [{ id: "a", start: 0, end: 10 }])).toEqual([]);
  });
  it("ranks real-frame activity and excludes previous selections", () => {
    const cuts = actionVideoCuts("a", 60, [{ time: 10, score: 50 }, { time: 30, score: 100 }, { time: 50, score: 20 }], 2, 6, [{ id: "a", start: 27, end: 33 }]);
    expect(cuts.map(cut => [cut.start, cut.end])).toEqual([[7, 13], [47, 53]]);
    expect(actionVideoCuts("a", 60, [{ time: 10, score: 5 }], 0, 5, [])).toEqual([]);
  });
  it("preserves distinct transitions and closings in restored designs", () => {
    for (const transition of ["zoom", "wipe", "push", "dip", "cut"]) for (const closing of ["stamp", "split", "plaque", "minimal"]) expect(normalizeVideoDesign({ transition, closing })).toMatchObject({ transition, closing });
  });
});


describe("Kinetic storytelling controls", () => {
  it("restores safe motion defaults without changing edited workout facts", () => {
    expect(normalizeVideoDesign({ specs: "10 Swings · 24kg", textEffect: "bad", overlay: "bad" })).toMatchObject({ specs: "10 Swings · 24kg", textEffect: "stagger", overlay: "glass", impactAudio: false });
    expect(normalizeVideoDesign({ motion: false, transition: "shutter", closing: "loop", textEffect: "wipe", overlay: "clean", impactAudio: true })).toMatchObject({ motion: false, transition: "shutter", closing: "loop", textEffect: "wipe", overlay: "clean", impactAudio: true });
  });
});
