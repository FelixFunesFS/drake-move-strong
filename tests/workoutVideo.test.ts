import { describe, expect, it } from "bun:test";
import { workoutVideoCopy } from "../src/components/admin/promo/workoutVideo";
import type { ProgramStep } from "../src/lib/workoutProgram";
const base: ProgramStep = { id: "one", exerciseId: null, name: "Swings", mode: "emom", rounds: 10, workSeconds: 60, reps: "10 swings", cues: ["Private cue"], regression: "Private note" };
describe("Workout video facts", () => {
  it("uses the saved EMOM dose without inventing performance or leaking notes", () => {
    const copy = workoutVideoCopy(base);
    expect(copy.kicker).toBe("ON THE FLOOR · EMOM");
    expect(copy.specs).toBe("10 swings · EMOM 10 min");
    expect(JSON.stringify(copy)).not.toContain("Private");
  });
  it("keeps a complex's movements in order and its prescribed sets", () => {
    const copy = workoutVideoCopy({ ...base, mode: "sets", sets: 4, reps: null, parts: ["2 cleans", "1 press", "3 squats"] });
    expect(copy.kicker).toBe("ON THE FLOOR · COMPLEX");
    expect(copy.specs).toBe("2 cleans\n1 press\n3 squats");
    expect(copy.support).toBe("4 rounds");
  });
  it("labels a partial complex showcase instead of silently omitting movements", () => {
    const copy = workoutVideoCopy({ ...base, mode: "sets", sets: 3, reps: null, parts: ["1 clean", "2 presses", "3 squats", "4 swings"] });
    expect(copy.specs.split("\n")).toHaveLength(3);
    expect(copy.support).toBe("+1 more movement · 3 rounds");
  });
  it("keeps matrix targets separate rather than flattening them into reps", () => {
    const copy = workoutVideoCopy({ ...base, mode: "ladder", sets: 1, roundMatrix: [{ name: "Swing", reps: ["10", "8", "6"] }, { name: "Squat", reps: ["5", "4", "3"] }] });
    expect(copy.specs).toBe("Swing · 10 → 8 → 6\nSquat · 5 → 4 → 3");
    expect(copy.kicker).toContain("ROUND MATRIX");
  });
});
