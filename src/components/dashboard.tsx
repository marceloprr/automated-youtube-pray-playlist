"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Church, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { AutomationPanel } from "@/components/automation-panel";
import { ConnectionPanel } from "@/components/connection-panel";
import { RoutineCard } from "@/components/routine-card";
import { RoutineEditor } from "@/components/routine-editor";
import { RunLog } from "@/components/run-log";
import { fetchPlan, fetchState, patchRoutine, runRoutine } from "@/lib/client";
import type { AppState } from "@/lib/client";
import { loadSessionRuns, mergeRuns, rememberSessionRun } from "@/lib/session-runs";
import { previewRunFromPlan } from "@/lib/preview-run";
import type { RoutineConfig, RoutinePlan, Run } from "@/lib/types";
import { runsOnDay } from "@/lib/time";

type PreviewLog = {
  at: string;
  videoCount: number;
  emptySlots: string[];
  warnings: string[];
};

function describePreview(plan: RoutinePlan): { level: "success" | "warning"; message: string; description?: string } {
  const emptySlots = plan.slots.filter((slot) => !slot.videos.length).map((slot) => slot.label);
  const videoLabel = `${plan.videos.length} video${plan.videos.length === 1 ? "" : "s"}`;
  if (plan.warnings.length) {
    return {
      level: "warning",
      message: `Preview ready · ${videoLabel}`,
      description: plan.warnings[0],
    };
  }
  if (emptySlots.length) {
    return {
      level: "warning",
      message: `Preview ready · ${videoLabel}`,
      description: `Still waiting on: ${emptySlots.join(", ")}`,
    };
  }
  return {
    level: "success",
    message: `Preview ready · ${videoLabel}`,
    description: plan.playlistTitle,
  };
}

const WRITE_LABEL = {
  youtube: {
    text: "Connected to YouTube",
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  simulated: {
    text: "Preview mode",
    className: "border-primary/30 bg-primary/10 text-primary",
  },
} as const;

export function Dashboard() {
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [plans, setPlans] = useState<Record<string, RoutinePlan>>({});
  const [planLoading, setPlanLoading] = useState<Record<string, boolean>>({});
  const [previewLogs, setPreviewLogs] = useState<Record<string, PreviewLog>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [sessionRuns, setSessionRuns] = useState<Run[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    setSessionRuns(loadSessionRuns());
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const loadState = useCallback(async () => {
    try {
      const next = await fetchState();
      if (mounted.current) {
        setState(next);
        setError(null);
      }
      return next;
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : "Could not reach the agent");
      return null;
    }
  }, []);

  const loadPlan = useCallback(async (routine: RoutineConfig, options: { announce?: boolean } = {}) => {
    if (!routine.enabled || !runsOnDay(routine, routine.timezone)) {
      setPlans((p) => {
        const next = { ...p };
        delete next[routine.id];
        return next;
      });
      if (options.announce) {
        toast.info(`${routine.name} is not scheduled today`);
      }
      return;
    }

    const toastId = options.announce
      ? toast.loading(`Checking channels for ${routine.name}…`, {
          description: "Looking for today's uploads — nothing is written to YouTube.",
        })
      : undefined;

    setPlanLoading((p) => ({ ...p, [routine.id]: true }));
    try {
      const plan = await fetchPlan(routine.id);
      if (!mounted.current) return;

      setPlans((p) => ({ ...p, [routine.id]: plan }));
      const emptySlots = plan.slots.filter((slot) => !slot.videos.length).map((slot) => slot.label);
      setPreviewLogs((logs) => ({
        ...logs,
        [routine.id]: {
          at: plan.generatedAt,
          videoCount: plan.videos.length,
          emptySlots,
          warnings: plan.warnings,
        },
      }));

      if (options.announce) {
        setSessionRuns(rememberSessionRun(previewRunFromPlan(plan)));
      }

      if (toastId) {
        const summary = describePreview(plan);
        if (summary.level === "warning") {
          toast.warning(summary.message, { id: toastId, description: summary.description });
        } else {
          toast.success(summary.message, { id: toastId, description: summary.description });
        }
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not build the preview";
      if (toastId) toast.error(message, { id: toastId });
      else toast.error(message);
    } finally {
      if (mounted.current) setPlanLoading((p) => ({ ...p, [routine.id]: false }));
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const next = await loadState();
      if (next) for (const routine of next.routines) void loadPlan(routine);
    })();
  }, [loadState, loadPlan]);

  useEffect(() => {
    const id = setInterval(() => void loadState(), 30_000);
    return () => clearInterval(id);
  }, [loadState]);

  const savePatch = async (routineId: string, patch: Partial<RoutineConfig>) => {
    try {
      const routine = await patchRoutine(routineId, patch);
      setState((s) =>
        s ? { ...s, routines: s.routines.map((r) => (r.id === routineId ? routine : r)) } : s,
      );
      await Promise.all([loadState(), loadPlan(routine)]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
      throw e;
    }
  };

  const build = async (routineId: string, notify = false) => {
    setBusy((b) => ({ ...b, [routineId]: true }));
    try {
      const { run, emailSent, emailError } = await runRoutine(routineId, { notify });
      if (run.status === "success") {
        toast.success(`${run.routineName} playlist is ready`, {
          description: `${run.videos.length} videos · ${run.playlistTitle ?? ""}`,
        });
      } else if (run.status === "partial") {
        toast.warning(`${run.routineName}: ${run.warnings[0] ?? "finished with warnings"}`);
      } else {
        toast.error(`${run.routineName} failed`, { description: run.error });
      }
      if (notify) {
        if (emailSent) toast.success("Email report sent");
        else if (emailError) toast.warning(emailError);
      }
      // Always persist in the browser — serverless hosts lose in-memory runs between requests.
      setSessionRuns(rememberSessionRun(run));
      const next = await loadState();
      const routine = next?.routines.find((r) => r.id === routineId);
      if (routine) await loadPlan(routine);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The build failed");
    } finally {
      setBusy((b) => ({ ...b, [routineId]: false }));
    }
  };

  if (!state) {
    return (
      <div className="flex min-h-svh items-center justify-center gap-3 text-muted-foreground">
        {error ? (
          <p className="max-w-sm text-center text-sm">{error}</p>
        ) : (
          <>
            <Loader2 className="size-4 animate-spin" />
            <span className="text-sm">Loading your routines…</span>
          </>
        )}
      </div>
    );
  }

  const mode = WRITE_LABEL[state.writeTarget];
  const editingRoutine = state.routines.find((r) => r.id === editing);
  const activityRuns = mergeRuns(sessionRuns, state.runs);

  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <div className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Church className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm leading-tight font-semibold">Vigil</p>
            <p className="truncate text-xs text-muted-foreground">Daily prayer playlist agent</p>
          </div>
          <Badge variant="outline" className={`font-normal ${mode.className}`}>
            {mode.text}
          </Badge>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <section className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Two playlists, rebuilt for you every day
          </h1>
          <p className="mt-2 text-muted-foreground">
            Each morning and each afternoon the agent looks for the day&apos;s new videos on the
            channels you follow, puts them in order with the prayers you always want, and refreshes
            your YouTube playlist. If a video isn&apos;t up yet, it waits and checks again instead of
            publishing an incomplete playlist.
          </p>
        </section>

        <section className="grid gap-5 lg:grid-cols-2">
          {state.routines.map((routine) => (
            <RoutineCard
              key={routine.id}
              routine={routine}
              schedule={state.schedules.find((s) => s.routineId === routine.id)}
              plan={plans[routine.id]}
              previewLog={previewLogs[routine.id]}
              planLoading={Boolean(planLoading[routine.id])}
              lastRun={activityRuns.find((r) => r.routineId === routine.id && !r.dryRun)}
              busy={Boolean(busy[routine.id])}
              onToggle={(enabled) => void savePatch(routine.id, { enabled })}
              onRun={(notify) => void build(routine.id, notify)}
              onRefresh={() => {
                const current = state.routines.find((r) => r.id === routine.id);
                if (current) void loadPlan(current, { announce: true });
              }}
              onEdit={() => setEditing(routine.id)}
            />
          ))}
        </section>

        <section className="grid gap-5 lg:grid-cols-[3fr_2fr]">
          <RunLog runs={activityRuns} />
          <div className="space-y-5">
            <AutomationPanel />
            <ConnectionPanel
            state={state}
            onChanged={async () => {
              await loadState();
              await Promise.all(state.routines.map((r) => loadPlan(r)));
            }}
          />
          </div>
        </section>
      </main>

      {editingRoutine && (
        <RoutineEditor
          key={editingRoutine.id}
          routine={editingRoutine}
          timezones={state.timezones}
          open={Boolean(editing)}
          onOpenChange={(open) => setEditing(open ? editing : null)}
          onSave={(patch) => savePatch(editingRoutine.id, patch)}
        />
      )}
    </div>
  );
}
