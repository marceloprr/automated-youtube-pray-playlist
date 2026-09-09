import { syncRoutine } from "@/lib/agent";
import { getStore } from "@/lib/store";
import {
  hasActiveSlotsToday,
  lastOccurrence,
  localDateKey,
  nextOccurrence,
  parseHhMm,
  runsOnDay,
  zonedParts,
  zonedTimeToInstant,
} from "@/lib/time";
import type { RoutineConfig, Run, RunTrigger } from "@/lib/types";

const RETRY_INTERVAL_MS = 10 * 60_000;
const TICK_MS = 60_000;

function retryDeadlineMs(routine: RoutineConfig, due: Date): number {
  if (routine.retryUntil) {
    const { hour, minute } = parseHhMm(routine.retryUntil);
    const day = zonedParts(due, routine.timezone);
    return zonedTimeToInstant(routine.timezone, day.year, day.month, day.day, hour, minute).getTime();
  }
  return due.getTime() + routine.retryWindowHours * 3_600_000;
}

export type RoutineSchedule = {
  routineId: string;
  enabled: boolean;
  nextRunAt: string;
  dueSince: string;
  shouldRun: boolean;
  reason: string;
};

export function evaluateRoutine(
  routine: RoutineConfig,
  now: Date = new Date(),
  options?: { catchUp?: boolean },
): RoutineSchedule {
  const due = lastOccurrence(routine.runAt, routine.timezone, now);
  const next = nextOccurrence(routine.runAt, routine.timezone, now);
  const info = {
    routineId: routine.id,
    enabled: routine.enabled,
    nextRunAt: next.toISOString(),
    dueSince: due.toISOString(),
  };

  if (!routine.enabled) return { ...info, shouldRun: false, reason: "Paused" };

  if (!runsOnDay(routine, routine.timezone, now)) {
    return { ...info, shouldRun: false, reason: "Not scheduled today" };
  }

  if (!hasActiveSlotsToday(routine, now)) {
    return { ...info, shouldRun: false, reason: "No slots scheduled today" };
  }

  // `due` is the most recent scheduled slot, which belongs to yesterday until
  // today's time arrives — so the wording has to distinguish the two cases.
  const dueIsToday = localDateKey(due, routine.timezone) === localDateKey(now, routine.timezone);
  const lastSuccess = routine.lastSuccessAt ? new Date(routine.lastSuccessAt).getTime() : 0;
  if (lastSuccess >= due.getTime()) {
    return {
      ...info,
      shouldRun: false,
      reason: dueIsToday ? "Already built today" : "Scheduled for later today",
    };
  }

  const elapsed = now.getTime() - due.getTime();
  if (!options?.catchUp) {
    const deadline = retryDeadlineMs(routine, due);
    if (now.getTime() > deadline) {
      return {
        ...info,
        shouldRun: false,
        reason: dueIsToday ? "Missed today's window" : "Scheduled for later today",
      };
    }
  } else if (!dueIsToday) {
    return { ...info, shouldRun: false, reason: "Scheduled for later today" };
  }

  const lastAttempt = routine.lastRunAt ? new Date(routine.lastRunAt).getTime() : 0;
  if (lastAttempt && now.getTime() - lastAttempt < RETRY_INTERVAL_MS) {
    return { ...info, shouldRun: false, reason: "Waiting before the next retry" };
  }

  return {
    ...info,
    shouldRun: true,
    reason: elapsed > 60_000 ? "Catching up on today's build" : "Scheduled time reached",
  };
}

export async function getSchedules(now: Date = new Date()): Promise<RoutineSchedule[]> {
  const store = await getStore();
  return store.config.routines.map((r) => evaluateRoutine(r, now));
}

async function runMatchingRoutines(
  trigger: RunTrigger,
  now: Date,
  match: (routine: RoutineConfig) => RoutineSchedule,
): Promise<{ ran: Run[]; skipped: RoutineSchedule[] }> {
  const store = await getStore();
  const ran: Run[] = [];
  const skipped: RoutineSchedule[] = [];

  for (const routine of [...store.config.routines]) {
    const schedule = match(routine);
    if (!schedule.shouldRun) {
      skipped.push(schedule);
      continue;
    }
    ran.push(await syncRoutine(routine.id, { trigger, now: new Date() }));
  }

  return { ran, skipped };
}

export async function runDueRoutines(
  trigger: RunTrigger = "schedule",
  now: Date = new Date(),
): Promise<{ ran: Run[]; skipped: RoutineSchedule[] }> {
  return runMatchingRoutines(trigger, now, (routine) => evaluateRoutine(routine, now));
}

/** Like `--due`, but keeps trying until each routine succeeds today — for delayed CI. */
export async function runCatchUpRoutines(
  trigger: RunTrigger = "schedule",
  now: Date = new Date(),
): Promise<{ ran: Run[]; skipped: RoutineSchedule[] }> {
  return runMatchingRoutines(trigger, now, (routine) => evaluateRoutine(routine, now, { catchUp: true }));
}

const globalRef = globalThis as typeof globalThis & { __prayerTimer?: NodeJS.Timeout };

export function schedulerRunning(): boolean {
  return Boolean(globalRef.__prayerTimer);
}

/**
 * Idempotent, so it can be called both from instrumentation at boot and lazily
 * from a request — dev servers do not always run instrumentation.
 */
export function startScheduler() {
  if (globalRef.__prayerTimer) return;
  if (process.env.PRAYER_ENABLE_SCHEDULER !== "1") return;

  const tick = async () => {
    try {
      const { ran } = await runDueRoutines("schedule");
      for (const run of ran) {
        console.log(`[agent] ${run.routineName}: ${run.status}${run.error ? ` — ${run.error}` : ""}`);
      }
    } catch (error) {
      console.error("[agent] scheduler tick failed", error);
    }
  };

  globalRef.__prayerTimer = setInterval(tick, TICK_MS);
  globalRef.__prayerTimer.unref?.();
  console.log(`[agent] scheduler started, checking every ${TICK_MS / 1000}s`);
  void tick();
}
