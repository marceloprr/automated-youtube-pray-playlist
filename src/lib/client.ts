import { withBasePath } from "@/lib/base-path";
import type { ChannelRef, ReadSource, RoutineConfig, RoutinePlan, Run, VideoRef, WriteTarget } from "@/lib/types";
import type { RoutineSchedule } from "@/lib/scheduler";
import type { AutomationInfo } from "@/lib/automation";

export type { AutomationInfo };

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
  return parse<AppState>(await fetch(withBasePath("/api/state"), { cache: "no-store" }));
}

export async function fetchPlan(routineId: string): Promise<RoutinePlan> {
  const body = await parse<{ plan: RoutinePlan }>(
    await fetch(withBasePath(`/api/plan/${routineId}`), { cache: "no-store" }),
  );
  return body.plan;
}

export async function patchRoutine(
  routineId: string,
  patch: Partial<RoutineConfig>,
): Promise<RoutineConfig> {
  const body = await parse<{ routine: RoutineConfig }>(
    await fetch(withBasePath(`/api/routines/${routineId}`), {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    }),
  );
  return body.routine;
}

export type RunResult = {
  run: Run;
  emailSent?: boolean;
  emailError?: string;
};

export async function runRoutine(
  routineId: string,
  options: { dryRun?: boolean; notify?: boolean } = {},
): Promise<RunResult> {
  const body = await parse<RunResult>(
    await fetch(withBasePath(`/api/run/${routineId}`), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dryRun: options.dryRun, notify: options.notify }),
    }),
  );
  return body;
}

export async function resolveChannel(query: string): Promise<ChannelRef> {
  const body = await parse<{ channel: ChannelRef }>(
    await fetch(withBasePath("/api/resolve"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "channel", query }),
    }),
  );
  return body.channel;
}

export async function resolveVideo(query: string): Promise<VideoRef> {
  const body = await parse<{ video: VideoRef }>(
    await fetch(withBasePath("/api/resolve"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "video", query }),
    }),
  );
  return body.video;
}

export async function fetchAutomation(): Promise<AutomationInfo> {
  return parse<AutomationInfo>(await fetch(withBasePath("/api/automation"), { cache: "no-store" }));
}

export async function resetSimulation(): Promise<void> {
  await parse(await fetch(withBasePath("/api/simulation"), { method: "POST" }));
}
