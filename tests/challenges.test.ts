import { describe, expect, it } from "vitest";
import {
  CHALLENGE_PRESETS, LOG_GRACE_DAYS, canJoinChallenge, challengePace, challengePhase, crossedMilestone, draftFromPreset,
  logProblem, logWindow, milestonesReached, paceSentence, parseAmount, validateChallengeDraft,
} from "../src/lib/challenges";

// The owner's two examples: 10,000 kettlebell swings and a 100-mile ruck, each over 30 days.
const swings = { starts_on: "2027-01-01", ends_on: "2027-01-30", target: 10000, decimals: 0, unit_one: "swing", unit_many: "swings", max_per_day: 1500, status: "published" as const };
const ruck = { starts_on: "2027-01-01", ends_on: "2027-01-30", target: 100, decimals: 1, unit_one: "mile", unit_many: "miles", max_per_day: 30, status: "published" as const };
const me = (total: number, joined_on = "2026-12-20") => ({ total, joined_on });

describe("challenge timing", () => {
  it("opens for entries on the start date and keeps them open 3 days after the end date", () => {
    expect(LOG_GRACE_DAYS).toBe(3);
    expect(challengePhase(swings, "2026-12-31")).toBe("upcoming");
    expect(challengePhase(swings, "2027-01-01")).toBe("running");
    expect(challengePhase(swings, "2027-01-30")).toBe("running");
    expect(challengePhase(swings, "2027-02-02")).toBe("grace");
    expect(challengePhase(swings, "2027-02-03")).toBe("closed");
  });

  it("lets members join until the end date, and only once it is published", () => {
    expect(canJoinChallenge(swings, "2026-12-05")).toBe(true);
    expect(canJoinChallenge(swings, "2027-01-30")).toBe(true);
    expect(canJoinChallenge(swings, "2027-01-31")).toBe(false);
    expect(canJoinChallenge({ ...swings, status: "draft" }, "2027-01-10")).toBe(false);
  });

  it("accepts entries for past challenge days but never for a future day or outside the challenge", () => {
    expect(logWindow(swings, "2026-12-31")).toBeNull();
    expect(logWindow(swings, "2027-01-10")).toEqual({ first: "2027-01-01", last: "2027-01-10" });
    expect(logWindow(swings, "2027-02-01")).toEqual({ first: "2027-01-01", last: "2027-01-30" });
    expect(logProblem(swings, "2027-01-10", "2027-01-09", 100, 0)).toBeNull();
    expect(logProblem(swings, "2027-01-10", "2027-01-11", 100, 0)).toMatch(/up to today/);
    expect(logProblem(swings, "2027-01-10", "2026-12-31", 100, 0)).toMatch(/inside the challenge/);
    expect(logProblem(swings, "2027-02-03", "2027-01-30", 100, 0)).toMatch(/closed/);
  });

  it("refuses an entry that takes a day over the owner's daily limit", () => {
    expect(logProblem(swings, "2027-01-10", "2027-01-10", 500, 1000)).toBeNull();
    expect(logProblem(swings, "2027-01-10", "2027-01-10", 501, 1000)).toMatch(/up to 1,500 swings a day/);
    expect(logProblem(swings, "2027-01-10", "2027-01-10", 0, 0)).toMatch(/above zero/);
    expect(logProblem(ruck, "2027-01-10", "2027-01-10", 0.1, 29.9)).toBeNull();
  });
});

describe("challenge pace", () => {
  it("spreads 10,000 swings over 30 days as 334 a day", () => {
    const pace = challengePace(swings, me(0), "2027-01-01");
    expect(pace.totalDays).toBe(30);
    expect(pace.dayNumber).toBe(1);
    expect(pace.daysLeft).toBe(30);
    expect(pace.dailyTarget).toBe(334);
    expect(pace.status).toBe("on-pace");
    expect(paceSentence(swings, pace)).toBe("On pace · 334 swings to go today");
  });

  it("tells a member how far ahead or behind they are and what a day needs to be", () => {
    // Day 4: an even pace is 1,000 by this morning and 1,334 by tonight.
    const ahead = challengePace(swings, me(1700), "2027-01-04");
    expect(ahead.status).toBe("ahead");
    expect(paceSentence(swings, ahead)).toBe("367 swings ahead of pace");

    const behind = challengePace(swings, me(400), "2027-01-04");
    expect(behind.status).toBe("behind");
    expect(behind.behindBy).toBe(600);
    expect(behind.perDayToFinish).toBe(356); // 9,600 left over 27 days, rounded up
    expect(paceSentence(swings, behind)).toBe("600 swings behind · 356 swings a day gets you there");
  });

  it("paces a late joiner over the days they have left instead of marking them behind", () => {
    const late = challengePace(swings, me(0, "2027-01-21"), "2027-01-21");
    expect(late.dailyTarget).toBe(1000);
    expect(late.status).toBe("on-pace");
    expect(late.behindBy).toBe(0);
  });

  it("keeps a decimal for miles", () => {
    const pace = challengePace(ruck, me(12.5), "2027-01-06");
    expect(pace.dailyTarget).toBe(3.4);
    expect(pace.remaining).toBe(87.5);
    expect(pace.perDayToFinish).toBe(3.5);
    expect(pace.percent).toBe(12.5);
  });

  it("marks the goal as reached, and a missed goal as ended", () => {
    expect(challengePace(swings, me(10000), "2027-01-20").status).toBe("finished");
    const ended = challengePace(swings, me(7400), "2027-02-01");
    expect(ended.status).toBe("ended");
    expect(ended.perDayToFinish).toBeNull();
    expect(paceSentence(swings, ended)).toBe("Ended at 7,400 of 10,000 swings");
  });

  it("celebrates each quarter of the goal once", () => {
    expect(milestonesReached(5200, 10000)).toEqual([0.25, 0.5]);
    expect(crossedMilestone(2400, 2500, 10000)).toBe(0.25);
    expect(crossedMilestone(2500, 2600, 10000)).toBeNull();
    expect(crossedMilestone(4900, 7600, 10000)).toBe(0.75);
    expect(crossedMilestone(9990, 10040, 10000)).toBe(1);
  });
});

describe("amounts and owner setup", () => {
  it("reads typed amounts and rejects anything that is not above zero", () => {
    expect(parseAmount("1,250", 0)).toBe(1250);
    expect(parseAmount("2.5", 1)).toBe(2.5);
    expect(parseAmount("2.56", 1)).toBe(2.6);
    expect(parseAmount("0", 0)).toBeNull();
    expect(parseAmount("-5", 0)).toBeNull();
    expect(parseAmount("ten", 0)).toBeNull();
    expect(parseAmount("", 0)).toBeNull();
  });

  it("starts a ready-made challenge on the first of next month for 30 days", () => {
    const draft = draftFromPreset("swings", "2026-12-05");
    expect(draft.title).toBe("10,000 Swing Challenge");
    expect(draft.starts_on).toBe("2027-01-01");
    expect(draft.ends_on).toBe("2027-01-30");
    expect(draftFromPreset("ruck", "2026-06-15").starts_on).toBe("2026-07-01");
  });

  it("accepts every ready-made challenge that has a name", () => {
    for (const preset of CHALLENGE_PRESETS) {
      const draft = { ...draftFromPreset(preset.id, "2026-12-05"), title: preset.title || "Plank minutes" };
      expect(validateChallengeDraft(draft).errors).toEqual({});
    }
  });

  it("catches the mistakes the database would refuse", () => {
    const base = draftFromPreset("swings", "2026-12-05");
    expect(validateChallengeDraft({ ...base, title: "" }).errors.title).toBeTruthy();
    expect(validateChallengeDraft({ ...base, target: "0" }).errors.target).toBeTruthy();
    expect(validateChallengeDraft({ ...base, max_per_day: "20000" }).errors.max_per_day).toMatch(/more than the goal/);
    expect(validateChallengeDraft({ ...base, quick_add: "50, 100, 2000" }).errors.quick_add).toMatch(/daily limit/);
    expect(validateChallengeDraft({ ...base, quick_add: "10, 20, 30, 40, 50" }).errors.quick_add).toMatch(/up to 4/);
    expect(validateChallengeDraft({ ...base, ends_on: "2026-12-31" }).errors.ends_on).toMatch(/before the start/);
    expect(validateChallengeDraft({ ...base, quick_add: "250 50,100" }).values?.quick_add).toEqual([50, 100, 250]);
  });
});
