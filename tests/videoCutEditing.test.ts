import { describe, expect, it } from "bun:test";
import { DEFAULT_VIDEO_DESIGN, resolveCutDesign, editCutDesign, cutMotionTime, type VideoCut } from "../src/components/admin/promo/videoTypes";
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
});
