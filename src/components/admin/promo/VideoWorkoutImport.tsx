import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dumbbell, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { addDaysToKey, formatClassTime, studioDateKey, studioToUtc } from "@/lib/studioTime";
import { parseProgram, type ProgramContent } from "@/lib/workoutProgram";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { workoutVideoCopy } from "./workoutVideo";

type Option = { id: string; label: string; today: boolean; content: ProgramContent };

export function VideoWorkoutImport({ disabled, activeWorkout, onRemove, onImport }: { disabled: boolean; activeWorkout?: string; onRemove: () => void; onImport: (copy: ReturnType<typeof workoutVideoCopy>) => void }) {
  const today = studioDateKey(new Date());
  const [selected, setSelected] = useState("");
  const [stepId, setStepId] = useState("");
  const workouts = useQuery({
    queryKey: ["video-workout-import", today], staleTime: 60_000,
    queryFn: async (): Promise<Option[]> => {
      const [templates, classes] = await Promise.all([
        supabase.from("workout_templates").select("id,current_version_id").eq("status", "published").not("current_version_id", "is", null).order("updated_at", { ascending: false }).limit(100),
        supabase.from("class_schedules").select("id,start_time,status").gte("start_time", studioToUtc(today, "00:00").toISOString()).lt("start_time", studioToUtc(addDaysToKey(today, 1), "00:00").toISOString()).order("start_time"),
      ]);
      if (templates.error || classes.error) throw new Error("Saved workouts could not load. Your video edits are safe.");
      const classRows = (classes.data ?? []).filter(row => row.status !== "cancelled");
      const ids = classRows.map(row => row.id);
      const versionIds = (templates.data ?? []).map(row => row.current_version_id!);
      const [versions, plans, displays] = await Promise.all([
        versionIds.length ? supabase.from("workout_template_versions").select("id,template_id,name,content").in("id", versionIds) : Promise.resolve({ data: [], error: null }),
        ids.length ? supabase.from("class_workout_plans").select("schedule_id,template_id,title").in("schedule_id", ids) : Promise.resolve({ data: [], error: null }),
        ids.length ? supabase.from("display_sessions").select("id,schedule_id,title,content").in("schedule_id", ids).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      ]);
      if (versions.error || plans.error || displays.error) throw new Error("Saved workouts could not load. Try again.");
      // A class plan may use an older workout outside the recent library page.
      const availableVersions = [...(versions.data ?? [])];
      const missingTemplateIds = [...new Set((plans.data ?? []).map(plan => plan.template_id).filter(id => !availableVersions.some(version => version.template_id === id)))];
      if (missingTemplateIds.length) {
        const linked = await supabase.from("workout_templates").select("current_version_id").in("id", missingTemplateIds);
        if (linked.error) throw new Error("Today’s planned workouts could not load. Try again.");
        const linkedIds = (linked.data ?? []).map(row => row.current_version_id).filter((id): id is string => Boolean(id));
        if (linkedIds.length) {
          const older = await supabase.from("workout_template_versions").select("id,template_id,name,content").in("id", linkedIds);
          if (older.error) throw new Error("Today’s planned workouts could not load. Try again.");
          availableVersions.push(...(older.data ?? []));
        }
      }
      const options: Option[] = [];
      for (const row of classRows) {
        const session = displays.data?.find(item => item.schedule_id === row.id);
        const plan = plans.data?.find(item => item.schedule_id === row.id);
        const version = availableVersions.find(item => item.template_id === plan?.template_id);
        const workout = session ?? version;
        if (workout) options.push({ id: `class-${row.id}`, today: true, label: `Today · ${formatClassTime(row.start_time)} · ${session?.title ?? plan?.title ?? version?.name}`, content: parseProgram(workout.content) });
      }
      for (const version of versions.data ?? []) options.push({ id: version.id, today: false, label: version.name, content: parseProgram(version.content) });
      return options;
    },
  });
  const option = workouts.data?.find(item => item.id === selected);
  const steps = option?.content.blocks.flatMap(block => block.steps.map(step => ({ step, block: block.title }))) ?? [];
  const chosen = steps.find(item => item.step.id === stepId)?.step;
  return <section className="space-y-3 border-b border-border pb-5">
    <div className="flex items-start gap-3"><Dumbbell className="mt-1 h-5 w-5 shrink-0 text-primary" /><div><h2 className="text-sm font-semibold">Showcase a workout</h2><p className="mt-1 text-xs leading-5 text-muted-foreground">Today’s class programming or a saved published workout. Choose the movement that matches your footage.</p></div></div>
    {activeWorkout && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-highlight/50 p-3"><p className="min-w-0 break-words text-xs font-semibold">Active workout: {activeWorkout}</p><Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => { setSelected(""); setStepId(""); onRemove(); }}>Remove workout</Button></div>}
    {workouts.isPending ? <p role="status" className="text-xs text-muted-foreground">Finding saved workouts…</p> : workouts.isError ? <div role="alert"><p className="text-xs text-muted-foreground">{workouts.error.message}</p><Button type="button" variant="ghost" size="sm" onClick={() => void workouts.refetch()}><RefreshCw />Try workouts again</Button></div> : !workouts.data?.length ? <p className="text-xs text-muted-foreground">No published workouts are available yet. Publish one in Workouts, then refresh here.</p> : <>
      {!workouts.data.some(item => item.today) && <p className="text-xs text-muted-foreground">No workout is linked to today’s classes yet. You can use a saved workout below.</p>}
      <div className="space-y-2"><Label>Saved workout</Label><Select value={selected} disabled={disabled} onValueChange={value => { setSelected(value); setStepId(""); }}><SelectTrigger aria-label="Saved workout"><SelectValue placeholder="Choose a workout" /></SelectTrigger><SelectContent>{workouts.data.map(item => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}</SelectContent></Select></div>
      {!!steps.length && <div className="space-y-2"><Label>Movement or complex</Label><Select value={stepId} disabled={disabled} onValueChange={setStepId}><SelectTrigger aria-label="Movement or complex"><SelectValue placeholder="Choose what to showcase" /></SelectTrigger><SelectContent>{steps.map(({ step, block }) => <SelectItem key={step.id} value={step.id}>{block} · {step.name}</SelectItem>)}</SelectContent></Select></div>}
      <Button type="button" size="sm" variant="outline" disabled={!chosen || disabled} onClick={() => chosen && onImport(workoutVideoCopy(chosen))}>Use workout in video</Button>
    </>}
    <p className="text-xs leading-5 text-muted-foreground">Import replaces the workout words. Remove workout restores your previous words. Review them before posting; no member details or coach notes are copied.</p>
    <Button type="button" variant="ghost" size="sm" disabled={disabled || workouts.isFetching} onClick={() => void workouts.refetch()}>Refresh workouts</Button>
  </section>;
}
