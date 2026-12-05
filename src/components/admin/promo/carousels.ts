import { supabase } from "@/integrations/supabase/client";
import { fetchPublicSchedule } from "@/lib/publicSchedule";
import { addDaysToKey, studioDateKey } from "@/lib/studioTime";
import { createSlide, MAX_SLIDES, type PromoSlide, type ScheduleRow } from "./types";

/** Rows that fit the board on every export size without the "+ more" line. */
export const BOARD_ROWS = 6;

interface ScheduleItem { class_date: string; start_time: string; class_name: string; is_online: boolean | null }

/** "08:00:00" on 2026-12-07 becomes MON · 8:00 AM. Schedule rows are already in studio time, so no zone maths here. */
export function toScheduleRow(item: ScheduleItem): ScheduleRow {
  const [hours, minutes] = item.start_time.split(":").map(Number);
  const day = new Date(`${item.class_date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }).toUpperCase();
  return {
    day,
    time: `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`,
    name: item.class_name,
    tag: item.is_online ? "Zoom" : "Studio",
  };
}

/** The next 7 days from whichever schedule the public site is showing. */
export async function loadWeekRows(): Promise<ScheduleRow[]> {
  const today = studioDateKey(new Date());
  const classes = await fetchPublicSchedule(today, addDaysToKey(today, 7));
  return classes.map(toScheduleRow);
}

const pick = (photos: string[], index: number) => photos[index % photos.length];

const introSlide = (photos: string[], index: number) =>
  createSlide("offer-spotlight", pick(photos, index), pick(photos, index + 1), {
    presetId: "studio-night",
    stat: "$0",
    statLabel: "TO START",
    kicker: "NEW HERE?",
    headline: "2-CLASS INTRO EXPERIENCE",
    subtitle: "Sign up and show up. All levels welcome.",
    focal: "DRAKE.FITNESS/INTRO",
  });

/** Cover, one board per six classes, then the intro offer. */
export async function buildWeekCarousel(photos: string[]): Promise<PromoSlide[]> {
  const rows = await loadWeekRows();
  if (!rows.length) throw new Error("No classes are on the schedule for the next 7 days.");
  const boards: PromoSlide[] = [];
  for (let start = 0; start < rows.length && boards.length < MAX_SLIDES - 2; start += BOARD_ROWS) {
    const chunk = rows.slice(start, start + BOARD_ROWS);
    const first = chunk[0].day;
    const last = chunk[chunk.length - 1].day;
    boards.push(createSlide("schedule-board", pick(photos, boards.length + 1), pick(photos, boards.length + 2), {
      rows: chunk,
      kicker: "THIS WEEK",
      headline: first === last ? first : `${first} – ${last}`,
    }));
  }
  return [
    createSlide("type-interlock", pick(photos, 0), pick(photos, 1), {
      ghostWord: "WEEK",
      kicker: "WEST ASHLEY · CHARLESTON",
      headline: "THIS WEEK AT DRAKE FITNESS",
      subtitle: "Swipe for every class, in studio and on Zoom.",
      focal: "SWIPE FOR TIMES",
    }),
    ...boards,
    introSlide(photos, boards.length + 3),
  ];
}

/** Cover, one card per class on this week's schedule (with its description), then the intro offer. */
export async function buildClassCarousel(photos: string[]): Promise<PromoSlide[]> {
  const [rows, types] = await Promise.all([
    loadWeekRows(),
    supabase.from("class_types").select("name, description").eq("is_active", true),
  ]);
  const names = [...new Set(rows.map((row) => row.name))].slice(0, MAX_SLIDES - 2);
  if (!names.length) throw new Error("No classes are on the schedule for the next 7 days.");
  const describe = (name: string) => (types.data ?? []).find((type) => type.name?.toLowerCase() === name.toLowerCase())?.description ?? "";
  return [
    createSlide("type-interlock", pick(photos, 0), pick(photos, 1), {
      ghostWord: "CLASSES",
      kicker: "WEST ASHLEY · CHARLESTON",
      headline: "OUR CLASSES",
      subtitle: "Small groups, hands-on coaching, something for every body.",
      focal: "SWIPE TO EXPLORE",
    }),
    ...names.map((name, index) => {
      const description = describe(name);
      const times = rows.filter((row) => row.name === name).slice(0, 3).map((row) => `${row.day} ${row.time}`).join(" · ");
      return createSlide("floating-card", pick(photos, index + 2), pick(photos, index + 3), {
        kicker: "CLASS SPOTLIGHT",
        headline: name,
        subtitle: description ? (description.length > 110 ? `${description.slice(0, 107).trimEnd()}…` : description) : times,
        focal: "TRY IT FREE",
        footer: description ? times : "drake.fitness/schedule",
      });
    }),
    introSlide(photos, names.length + 2),
  ];
}
