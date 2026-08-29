import type { ChannelRef, ReadSource, RoutineConfig, RoutinePlan, Run, VideoRef, WriteTarget } from "@/lib/types";
import type { RoutineSchedule } from "@/lib/scheduler";

export type AppState = {
  now: string;
  readSource: ReadSource;
  writeTarget: WriteTarget;
  hasApiKey: boolean;
  hasOAuth: boolean;
  ephemeral: boolean;
  schedulerEnabled: boolean;
  schedulerRunning: boolean;
  routines: RoutineConfig[];
  runs: Run[];
  schedules: RoutineSchedule[];
  timezones: string[];
};

async function parse<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error || `Request failed (${res.status})`);
  return body as T;
}

export async function fetchState(): Promise<AppState> {
  return parse<AppState>(await fetch("/api/state", { cache: "no-store" }));
}

export async function fetchPlan(routineId: string): Promise<RoutinePlan> {
  const body = await parse<{ plan: RoutinePlan }>(
    await fetch(`/api/routines/${routineId}/plan`, { cache: "no-store" }),
  );
  return body.plan;
}

export async function patchRoutine(
  routineId: string,
  patch: Partial<RoutineConfig>,
): Promise<RoutineConfig> {
  const body = await parse<{ routine: RoutineConfig }>(
    await fetch(`/api/routines/${routineId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    }),
  );
  return body.routine;
}

export async function runRoutine(routineId: string, dryRun = false): Promise<Run> {
  const body = await parse<{ run: Run }>(
    await fetch(`/api/routines/${routineId}/run`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dryRun }),
    }),
  );
  return body.run;
}

export async function resolveChannel(query: string): Promise<ChannelRef> {
  const body = await parse<{ channel: ChannelRef }>(
    await fetch("/api/resolve", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "channel", query }),
    }),
  );
  return body.channel;
}

export async function resolveVideo(query: string): Promise<VideoRef> {
  const body = await parse<{ video: VideoRef }>(
    await fetch("/api/resolve", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "video", query }),
    }),
  );
  return body.video;
}

export async function resetSimulation(): Promise<void> {
  await parse(await fetch("/api/simulation", { method: "POST" }));
}
