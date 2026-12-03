import { describe, expect, test } from "bun:test";
import { calculateEstimatedMrr, calculateFillRate, calculateIntroConversionRate, toCsv } from "../src/lib/reportingMetrics";

describe("Phase 4 reporting metrics", () => {
  test("calculates MRR from active four-week memberships only", () => {
    const mrr = calculateEstimatedMrr([
      { status: "active", plan: { name: "Foundation", price: 225, billing_interval: "four_week" } },
      { status: "active", plan: { name: "Longevity", price: 250, billing_interval: "four_week" } },
      { status: "past_due", plan: { name: "Foundation", price: 225, billing_interval: "four_week" } },
      { status: "active", plan: { name: "2-Class Intro", price: 0, billing_interval: "one_time" } },
    ]);
    expect(mrr).toBe(475);
  });

  test("calculates schedule fill rate safely", () => {
    expect(calculateFillRate([])).toBe(0);
    expect(calculateFillRate([{ capacity: 12, booked_count: 6 }, { capacity: 10, booked_count: 5 }])).toBe(50);
  });

  test("calculates intro conversion rate", () => {
    expect(calculateIntroConversionRate(0, 0)).toBe(0);
    expect(calculateIntroConversionRate(10, 2)).toBe(20);
  });

  test("escapes CSV values containing commas and quotes", () => {
    const csv = toCsv(["Plan", "Note"], [["Foundation, 8/mo", 'Said "great"']]);
    expect(csv).toBe('Plan,Note\n"Foundation, 8/mo","Said ""great"""');
  });
});