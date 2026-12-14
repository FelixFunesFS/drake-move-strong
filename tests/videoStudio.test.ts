import { describe, expect, it } from "vitest";
import { PALETTE_PRESETS } from "../src/lib/graphics/palette";
import { wrapVideoText } from "../src/components/admin/promo/videoRenderer";
import {
  DEFAULT_VIDEO_DESIGN, VIDEO_FORMATS, VIDEO_RECIPES, clampVideoTrim, normalizeVideoDesign,
  pickRecipeCopy, preferredVideoMimeType, selectedVideoSeconds,
} from "../src/components/admin/promo/videoTypes";


describe("Video Studio brand and editing rules", () => {
  it("offers white and near-black alongside every existing generated-media colour story", () => {
    const grounds = PALETTE_PRESETS.map((preset) => preset.ground);
    expect(grounds).toContain("#FFFFFF");
    expect(grounds).toContain("#0F1414");
    for (const preset of PALETTE_PRESETS) expect(normalizeVideoDesign({ presetId: preset.id }).presetId).toBe(preset.id);
  });

  it("keeps three focused motion recipes and three practical aspect ratios", () => {
    expect(VIDEO_RECIPES.map((recipe) => recipe.id)).toEqual(["coach-cue", "floor-pulse", "client-win"]);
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
