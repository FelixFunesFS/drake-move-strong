import { describe, expect, it } from "bun:test";
import { cameraDriftScale, chapterPosition, kineticPose, loopBlend } from "../src/components/admin/promo/videoMotion";
describe("Media-clock effects", () => {
  it("staggered words reveal separately and settle at their final pose", () => {
    expect(kineticPose(0.05, 0).reveal).toBeGreaterThan(0);
    expect(kineticPose(0.05, 0.15).reveal).toBe(0);
    expect(kineticPose(1)).toEqual({ reveal: 1, scale: 1, lift: 0 });
    expect(kineticPose(0.3).scale).toBeLessThan(1);
  });
  it("motion off removes all kinetic transforms regardless of time", () => {
    expect(kineticPose(-1, 4, false)).toEqual({ reveal: 1, scale: 1, lift: 0 });
  });
  it("uses bounded story chapters instead of inventing reps or rounds", () => {
    expect(chapterPosition(0, 9, 3)).toEqual({ index: 0, progress: 0, localTime: 0 });
    expect(chapterPosition(4.5, 9, 3)).toEqual({ index: 1, progress: 0.5, localTime: 1.5 });
    expect(chapterPosition(10, 9, 3).index).toBe(2);
    expect(chapterPosition(10, 9, 3).progress).toBe(1);
    expect(chapterPosition(0, 9, 0).index).toBe(-1);
  });
  it("blends back to the actual opening only at the exit", () => {
    expect(loopBlend(4, 10, true)).toBe(0);
    expect(loopBlend(9.8, 10, true)).toBeGreaterThan(0);
    expect(loopBlend(10, 10, true)).toBe(1);
    expect(loopBlend(10, 10, false)).toBe(0);
  });
});

describe("Per-cut camera drift", () => {
  it("pushes from original framing to six percent, bounded at either end", () => {
    expect(cameraDriftScale(0, 10, true)).toBe(1);
    expect(cameraDriftScale(5, 10, true)).toBe(1.03);
    expect(cameraDriftScale(10, 10, true)).toBe(1.06);
    expect(cameraDriftScale(50, 10, true)).toBe(1.06);
    expect(cameraDriftScale(-5, 10, true)).toBe(1);
  });
  it("disabled drift preserves framing at every timestamp", () => {
    expect(cameraDriftScale(7, 10, false)).toBe(1);
  });
});
