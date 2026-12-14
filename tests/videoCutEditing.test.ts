import { describe, expect, it } from "bun:test";
import { DEFAULT_VIDEO_DESIGN, resolveCutDesign, editCutDesign, cutMotionTime, randomizeVideoEffects, type VideoCut } from "../src/components/admin/promo/videoTypes";
import { kineticPose } from "../src/components/admin/promo/videoMotion";
describe("Independent cut editing", () => {
  const cuts: VideoCut[] = [{ id: "same", cutId: "a", start: 0, end: 5 }, { id: "same", cutId: "b", start: 7, end: 12 }];
  it("keeps different words and motion on cuts of the same source", () => {
    const edited = editCutDesign(cuts, 1, { headline: "SECOND CUT", textEffect: "wipe", overlay: "outline" });
    expect(resolveCutDesign(DEFAULT_VIDEO_DESIGN, edited[0]).headline).toBe(DEFAULT_VIDEO_DESIGN.headline);
    expect(resolveCutDesign(DEFAULT_VIDEO_DESIGN, edited[1])).toMatchObject({ headline: "SECOND CUT", textEffect: "wipe", overlay: "outline", trimEnd: 15, closing: "stamp" });
    expect(cuts[1].design).toBeUndefined();
    expect(resolveCutDesign(DEFAULT_VIDEO_DESIGN, [...edited].reverse()[0]).headline).toBe("SECOND CUT");
  });
  it("entire-reel edits replace only the chosen setting's overrides", () => {
    const edited = editCutDesign(cuts, 1, { headline: "SECOND", overlay: "outline" });
    const all = editCutDesign(edited, 0, { headline: "EVERY CUT" }, true);
    expect(resolveCutDesign({ ...DEFAULT_VIDEO_DESIGN, headline: "EVERY CUT" }, all[1])).toMatchObject({ headline: "EVERY CUT", overlay: "outline" });
  });
  it("replays entrances on the next cut without changing global time", () => {
    expect(cutMotionTime(5.1, 0.1)).toBe(0.1);
    expect(kineticPose(cutMotionTime(5.1, 0.1)).reveal).toBeLessThan(1);
    expect(kineticPose(cutMotionTime(6, 1)).reveal).toBe(1);
    expect(cutMotionTime(5)).toBe(5);
  });
  it("randomizes only the selected cut, preserving footage, timing, colours and copy", () => {
    const original = editCutDesign(cuts, 1, { headline: "KEEP THIS", specs: "EMOM 10", presetId: "daylight", motion: false });
    const next = randomizeVideoEffects(original, DEFAULT_VIDEO_DESIGN, 1, false, () => 0);
    expect(next[0]).toBe(original[0]);
    expect(next[1]).toMatchObject({ id: "same", cutId: "b", start: 7, end: 12, design: { headline: "KEEP THIS", specs: "EMOM 10", presetId: "daylight", motion: true } });
    const before = resolveCutDesign(DEFAULT_VIDEO_DESIGN, original[1]);
    const after = resolveCutDesign(DEFAULT_VIDEO_DESIGN, next[1]);
    for (const key of ["transition", "textEffect", "overlay"] as const) expect(after[key]).not.toBe(before[key]);
    expect(original[1].design?.motion).toBe(false);
  });
  it("gives adjacent cuts different effects and rerolls without repeating current choices", () => {
    const next = randomizeVideoEffects(cuts, DEFAULT_VIDEO_DESIGN, 0, true, () => 0.5);
    const rerolled = randomizeVideoEffects(next, DEFAULT_VIDEO_DESIGN, 0, true, () => 0.5);
    for (const key of ["transition", "textEffect", "overlay"] as const) {
      expect(next[0].design?.[key]).not.toBe(next[1].design?.[key]);
      next.forEach((cut, i) => expect(rerolled[i].design?.[key]).not.toBe(cut.design?.[key]));
    }
    expect(randomizeVideoEffects([], DEFAULT_VIDEO_DESIGN, 0)).toEqual([]);
  });
});
