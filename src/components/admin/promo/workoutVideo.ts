import { doseLabel, loadLabel, stepParts, type ProgramStep } from "@/lib/workoutProgram";

/** Programmed facts only. Never infer measured reps, a live timer, or private coaching notes. */
export function workoutVideoCopy(step: ProgramStep) {
  const parts = stepParts(step);
  const matrix = step.roundMatrix?.filter(row => row.name.trim());
  const mode = parts.length ? "COMPLEX" : matrix?.length ? "ROUND MATRIX" : step.mode === "emom" ? "EMOM" : step.mode === "ladder" ? "LADDER / PYRAMID" : step.mode === "time" ? "INTERVALS" : "STRENGTH PRACTICE";
  const details = matrix?.length ? matrix.map(row => `${row.name} · ${row.reps.join(" → ")}`) : parts.length ? parts : [doseLabel(step)];
  const specs = details.filter(Boolean).slice(0, 3).map(line => line.length > 76 ? `${line.slice(0, 75)}…` : line).join("\n");
  const support = [details.length > 3 ? `+${details.length - 3} more ${details.length === 4 ? "movement" : "movements"}` : null, parts.length || matrix?.length ? doseLabel(step) : null, loadLabel(step), step.restSeconds ? `${step.restSeconds}s rest` : null, step.capSeconds ? `${Math.round(step.capSeconds / 60)} min cap` : null].filter(Boolean).join(" · ");
  return { kicker: `ON THE FLOOR · ${mode}`, headline: step.name.slice(0, 90), support: support.slice(0, 150), specs };
}
