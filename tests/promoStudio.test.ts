import { describe, expect, it } from "vitest";
import { getExportSize, EXPORT_SIZES } from "../src/lib/graphics/export";
import { getPreset } from "../src/lib/graphics/palette";
import { BOARD_ROWS, toScheduleRow } from "../src/components/admin/promo/carousels";
import { switchTemplate } from "../src/components/admin/promo/deck";
import { buildFrame, fitText, scheduleBoardLayout } from "../src/components/admin/promo/frame";
import { createSlide, getTemplate, PROMO_TEMPLATES, rowsToText, textToRows } from "../src/components/admin/promo/types";

const fx = { duotone: "none", grain: "none" };

describe("Social Graphics design studio", () => {
  it("keeps the words and colours the owner chose when the layout changes, and swaps untouched sample copy", () => {
    const start = createSlide("floating-card", "a.jpg", "b.jpg");
    const edited = { ...start, headline: "HOLIDAY HOURS", presetId: "daylight" as const };
    const next = switchTemplate(edited, "event-plate");
    expect(next.template).toBe("event-plate");
    expect(next.headline).toBe("HOLIDAY HOURS");
    expect(next.presetId).toBe("daylight");
    expect(next.photo).toBe("a.jpg");
    // The kicker was still the old layout's sample, so the new layout's sample replaces it.
    expect(next.kicker).toBe(getTemplate("event-plate").defaults.kicker);
    expect(next.stat).toBe(getTemplate("event-plate").defaults.stat);
  });

  it("falls back to the first layout for a layout name it does not know (older AI packages)", () => {
    expect(getTemplate("full-bleed").id).toBe(PROMO_TEMPLATES[0].id);
    expect(switchTemplate(createSlide("duo-frame", "a.jpg", "b.jpg"), "circle-cutout").template).toBe(PROMO_TEMPLATES[0].id);
  });

  it("reads and writes the class list one class per line", () => {
    const rows = textToRows("mon 8:00 AM | KB Strong | Studio\n\n  Wed 6:45 AM | Mobility  \nFri 11:00 AM | Zoom KB | Zoom");
    expect(rows).toEqual([
      { day: "MON", time: "8:00 AM", name: "KB Strong", tag: "Studio" },
      { day: "WED", time: "6:45 AM", name: "Mobility", tag: "" },
      { day: "FRI", time: "11:00 AM", name: "Zoom KB", tag: "Zoom" },
    ]);
    expect(textToRows(rowsToText(rows))).toEqual(rows);
  });

  it("turns a schedule entry into a studio-time row without shifting the day or hour", () => {
    expect(toScheduleRow({ class_date: "2026-12-07", start_time: "08:00:00", class_name: "KB STrong Group Fitness", is_online: false }))
      .toEqual({ day: "MON", time: "8:00 AM", name: "KB STrong Group Fitness", tag: "Studio" });
    expect(toScheduleRow({ class_date: "2026-12-08", start_time: "18:00:00", class_name: "ZOOM KB STrong", is_online: true }))
      .toEqual({ day: "TUE", time: "6:00 PM", name: "ZOOM KB STrong", tag: "Zoom" });
    expect(toScheduleRow({ class_date: "2026-12-12", start_time: "00:30:00", class_name: "Late", is_online: null }).time).toBe("12:30 AM");
  });

  it("gives every size a readable frame, hides the supporting line on the shortest banner and reserves story safe areas", () => {
    for (const spec of EXPORT_SIZES) {
      const frame = buildFrame(spec, getPreset("studio-night"), fx);
      expect(frame.type.body, spec.label).toBeGreaterThanOrEqual(12.5);
      expect(frame.type.kicker, spec.label).toBeGreaterThanOrEqual(10);
      expect(frame.pad * 2, spec.label).toBeLessThan(frame.w / 3);
    }
    expect(buildFrame(getExportSize("email-wide"), getPreset("studio-night"), fx).showBody).toBe(false);
    expect(buildFrame(getExportSize("email-card"), getPreset("studio-night"), fx).showBody).toBe(true);
    const story = buildFrame(getExportSize("ig-story"), getPreset("studio-night"), fx);
    expect(story.safe.top).toBeGreaterThan(0);
    expect(story.safe.bottom).toBeGreaterThan(story.safe.top);
    expect(buildFrame(getExportSize("ig-post"), getPreset("studio-night"), fx).safe).toEqual({ top: 0, bottom: 0 });
    expect(buildFrame(getExportSize("og"), getPreset("studio-night"), fx).orient).toBe("wide");
    expect(buildFrame(getExportSize("ig-square"), getPreset("studio-night"), fx).orient).toBe("square");
  });

  it("shrinks long headlines instead of letting them overflow, down to a floor", () => {
    expect(fitText("SHORT", 64, 22)).toBe(64);
    const long = fitText("A VERY LONG HEADLINE THAT KEEPS GOING AND GOING", 64, 22);
    expect(long).toBeLessThan(64);
    expect(fitText("X".repeat(400), 64, 22)).toBeCloseTo(64 * 0.56);
  });

  it("every layout's sample copy fits its own guide lengths, and a carousel board fits every size", () => {
    for (const template of PROMO_TEMPLATES) {
      for (const field of template.fields) {
        const value = String(template.defaults[field.key] ?? "");
        expect(value.length, `${template.label} ${field.label}`).toBeLessThanOrEqual(field.max);
      }
    }
    for (const spec of EXPORT_SIZES) {
      const frame = buildFrame(spec, getPreset("studio-night"), fx);
      expect(scheduleBoardLayout(frame).capacity, spec.label).toBeGreaterThanOrEqual(BOARD_ROWS);
    }
  });
});
