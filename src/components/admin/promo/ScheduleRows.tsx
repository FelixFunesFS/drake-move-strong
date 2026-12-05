import { useEffect, useState } from "react";
import { CalendarClock, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { InfoTip, WithTip } from "@/components/ui/info-tip";
import { loadWeekRows } from "./carousels";
import { rowsToText, textToRows, type ScheduleRow } from "./types";

const same = (a: ScheduleRow[], b: ScheduleRow[]) => JSON.stringify(a) === JSON.stringify(b);

/** The classes shown on the Schedule Board: pulled from the live schedule, then editable line by line. */
export function ScheduleRows({ rows, onChange }: { rows: ScheduleRow[]; onChange: (rows: ScheduleRow[]) => void }) {
  const [text, setText] = useState(() => rowsToText(rows));
  const [loading, setLoading] = useState(false);

  // Rows can change from outside (another slide, a loaded week); typing must never be overwritten mid-word.
  useEffect(() => {
    setText((current) => (same(textToRows(current), rows) ? current : rowsToText(rows)));
  }, [rows]);

  const loadWeek = async () => {
    setLoading(true);
    try {
      const week = await loadWeekRows();
      if (!week.length) {
        toast.info("No classes are on the schedule for the next 7 days.");
        return;
      }
      onChange(week);
      toast.success(`Loaded ${week.length} classes from the live schedule`);
    } catch {
      toast.error("The schedule could not be loaded. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2 rounded-lg bg-surface-2 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor="promo-rows" className="flex items-center gap-1 text-xs font-semibold">
          Classes on the board
          <InfoTip tip="One class per line, written as: Day Time | Class | Tag. Example: Mon 8:00 AM | KB Strong | Studio. Classes that do not fit the chosen size are counted in a “+ more” line instead of being squeezed." label="How to write the class list" />
        </Label>
        <WithTip tip="Replaces the list with the next 7 days from the schedule your website is showing.">
          <Button type="button" size="sm" variant="outline" onClick={loadWeek} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarClock className="h-4 w-4" />}
            Load this week
          </Button>
        </WithTip>
      </div>
      <Textarea
        id="promo-rows"
        value={text}
        rows={Math.min(10, Math.max(4, rows.length + 1))}
        spellCheck={false}
        onChange={(event) => { setText(event.target.value); onChange(textToRows(event.target.value)); }}
        className="bg-card font-mono text-xs leading-relaxed"
        aria-describedby="promo-rows-help"
      />
      <p id="promo-rows-help" className="text-xs text-muted-foreground">{rows.length} {rows.length === 1 ? "class" : "classes"} · the sample list is a typical week until you load the live schedule.</p>
    </div>
  );
}
