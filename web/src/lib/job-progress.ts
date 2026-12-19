import type { JobEvent } from "./client";

export type StageRow = { id: string; done?: number; total?: number; note?: string };
export type JobProgress = { stages: StageRow[]; waiting: string | null };

/** Capacity notes can arrive before the pipeline has a named stage. */
export function updateJobProgress<T extends JobProgress>(run: T, event: JobEvent): T {
  const data = (event.data ?? {}) as { reason?: string; note?: string; done?: number; total?: number };
  if (event.type === "job.queued") return data.reason
    ? { ...run, waiting: data.note ?? "Waiting for capacity. Nothing has been charged yet." } : run;
  if (event.type === "job.running") return { ...run, waiting: null };
  if (event.type !== "job.stage") return run;
  if (!event.stage) return data.note ? { ...run, waiting: data.note } : run;
  const stages = [...run.stages];
  const index = stages.findIndex(stage => stage.id === event.stage);
  const row: StageRow = { id: event.stage, done: data.done || undefined, total: data.total || undefined, note: data.note };
  if (index >= 0) stages[index] = { ...stages[index], ...row, note: data.note ?? stages[index].note };
  else stages.push(row);
  return { ...run, stages, waiting: null };
}
