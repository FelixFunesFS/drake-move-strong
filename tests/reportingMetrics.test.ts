import { describe, expect, test } from "bun:test";
import { introConversion, pct, reportRange, toCsv } from "../src/lib/reportingMetrics";

describe("reporting", () => {
  const now = new Date("2026-12-10T15:00:00Z"); // Thursday 10:00 AM Eastern

  test("report windows are whole Eastern days ending tonight", () => {
    const week = reportRange("last7", now);
    expect(week.from.toISOString()).toBe("2026-12-04T05:00:00.000Z");
    expect(week.to.toISOString()).toBe("2026-12-11T05:00:00.000Z");
    expect(reportRange("last28", now).from.toISOString()).toBe("2026-11-13T05:00:00.000Z");
    expect(reportRange("year", now).from.toISOString()).toBe("2026-01-01T05:00:00.000Z");
  });

  test("custom dates include the whole last day and fall back when reversed", () => {
    const custom = reportRange("custom", now, { from: "2026-11-01", to: "2026-11-30" });
    expect(custom.from.toISOString()).toBe("2026-11-01T04:00:00.000Z"); // still daylight time on Nov 1 at midnight
    expect(custom.to.toISOString()).toBe("2026-12-01T05:00:00.000Z");
    expect(reportRange("custom", now, { from: "2026-12-05", to: "2026-12-01" })).toEqual(reportRange("last28", now));
  });

  test("percentages are safe for empty and over-full inputs", () => {
    expect(pct(0, 0)).toBe(0);
    expect(pct(11, 22)).toBe(50);
    expect(pct(30, 22)).toBe(100);
  });

  test("intro conversion is measured against the 10% target", () => {
    expect(introConversion(2, 10, 10)).toEqual({ rate: 20, onTarget: true });
    expect(introConversion(1, 20, 10)).toEqual({ rate: 5, onTarget: false });
    expect(introConversion(0, 0, 10)).toEqual({ rate: 0, onTarget: false });
  });

  test("CSV values containing commas and quotes are escaped", () => {
    expect(toCsv(["Plan", "Note"], [["Foundation, 8/mo", 'Said "great"']])).toBe('Plan,Note\n"Foundation, 8/mo","Said ""great"""');
  });
});
