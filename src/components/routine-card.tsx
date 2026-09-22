"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Pencil,
  Play,
  RefreshCw,
  RotateCw,
  Sun,
  Sunrise,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { VideoRow } from "@/components/video-row";
import { adHocPlaylistUrl, playlistUrl as youtubePlaylistUrl } from "@/lib/links";
import { formatRelative, routineScheduleSummary, runsOnDay } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { RoutineConfig, RoutinePlan, Run } from "@/lib/types";
import type { RoutineSchedule } from "@/lib/scheduler";

type PreviewLog = {
  at: string;
  videoCount: number;
  emptySlots: string[];
  warnings: string[];
};

const ACCENTS = {
  sunrise: {
    icon: Sunrise,
    ring: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
    bar: "from-amber-400 to-orange-500",
  },
  sun: {
    icon: Sun,
    ring: "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300",
    bar: "from-indigo-400 to-violet-500",
  },
} as const;

function StatusPill({ run }: { run?: Run }) {
  if (!run) {
    return (
      <Badge variant="outline" className="gap-1 font-normal text-muted-foreground">
        <Clock className="size-3" /> Not built yet
      </Badge>
    );
  }
  const map = {
    success: { icon: CheckCircle2, className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", label: "Built" },
    partial: { icon: AlertTriangle, className: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300", label: run.awaitingUpload ? "Waiting" : "Partial" },
    failed: { icon: XCircle, className: "border-destructive/30 bg-destructive/10 text-destructive", label: "Failed" },
  }[run.status];
  const Icon = map.icon;
  return (
    <Badge variant="outline" className={cn("gap-1 font-normal", map.className)}>
      <Icon className="size-3" /> {map.label} {formatRelative(run.finishedAt)}
    </Badge>
  );
}

export function RoutineCard({
  routine,
  schedule,
  plan,
  previewLog,
  planLoading,
  lastRun,
  busy,
  onToggle,
  onRun,
  onRefresh,
  onEdit,
}: {
  routine: RoutineConfig;
  schedule?: RoutineSchedule;
  plan?: RoutinePlan;
  previewLog?: PreviewLog;
  planLoading: boolean;
  lastRun?: Run;
  busy: boolean;
  onToggle: (enabled: boolean) => void;
  onRun: (notify: boolean) => void;
  onRefresh: () => void;
  onEdit: () => void;
}) {
  const accent = ACCENTS[routine.emoji === "sunrise" ? "sunrise" : "sun"];
  const Icon = accent.icon;
  const [showWarnings, setShowWarnings] = useState(true);
  const [notifyEmail, setNotifyEmail] = useState(false);
  // A simulated playlist has no page on YouTube, so only link out to a real one.
  const playlistUrl = youtubePlaylistUrl(routine.playlistId);
  const listenUrl = adHocPlaylistUrl((plan?.videos ?? []).map((v) => v.videoId));
  const runsToday = runsOnDay(routine, routine.timezone);
  const offToday = routine.enabled && !runsToday;
  const offTodayLabel =
    routine.id === "afternoon"
      ? "No afternoon playlist today — weekdays only."
      : routine.id === "morning"
        ? "No morning playlist today — weekdays only."
        : `No playlist today — weekdays only.`;

  return (
    <Card className="relative gap-0 overflow-hidden py-0">
      <div className={cn("h-1 w-full bg-gradient-to-r", accent.bar)} />

      <CardHeader className="gap-0 px-5 pt-5 pb-4">
        <div className="flex items-start gap-3">
          <div className={cn("grid size-11 shrink-0 place-items-center rounded-xl", accent.ring)}>
            <Icon className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg leading-tight font-semibold">{routine.name}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {routineScheduleSummary(routine)}
            </p>
          </div>
          <Switch
            checked={routine.enabled}
            onCheckedChange={onToggle}
            aria-label={`${routine.enabled ? "Pause" : "Resume"} ${routine.name}`}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <StatusPill run={lastRun} />
          {routine.weekdaysOnly && (
            <Badge variant="outline" className="font-normal text-muted-foreground">
              Mon–Fri
            </Badge>
          )}
          <Badge variant="outline" className="gap-1 font-normal text-muted-foreground">
            <Clock className="size-3" />
            {!routine.enabled
              ? "Paused"
              : offToday
                ? "Off today"
                : schedule
                  ? `Next ${formatRelative(schedule.nextRunAt)}`
                  : "—"}
          </Badge>
        </div>
        {offToday && routine.id === "afternoon" && (
          <p className="mt-2 text-xs text-muted-foreground">
            Quaresma is included in the morning playlist on weekends instead.
          </p>
        )}
      </CardHeader>

      <Separator />

      <CardContent className="flex-1 px-5 py-4">
        {offToday ? (
          <div className="flex min-h-[8rem] flex-col items-center justify-center rounded-lg border border-dashed px-4 py-8 text-center">
            <p className="text-sm text-muted-foreground">{offTodayLabel}</p>
          </div>
        ) : (
          <>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold">Today&apos;s playlist</h3>
              <span className="text-xs text-muted-foreground">
                {previewLog
                  ? `Checked ${formatRelative(previewLog.at)} · ${previewLog.videoCount} video${previewLog.videoCount === 1 ? "" : "s"}`
                  : plan
                    ? `${plan.videos.length} video${plan.videos.length === 1 ? "" : "s"}`
                    : ""}
              </span>
            </div>

            {previewLog && (previewLog.emptySlots.length > 0 || previewLog.warnings.length > 0) && (
              <p className="mb-3 text-xs text-muted-foreground">
                {previewLog.emptySlots.length > 0
                  ? `Waiting on: ${previewLog.emptySlots.join(", ")}`
                  : previewLog.warnings[0]}
              </p>
            )}

            {planLoading && !plan && (
              <div className="space-y-3 py-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex gap-3">
                    <Skeleton className="h-12 w-[5.3rem] rounded-md" />
                    <div className="flex-1 space-y-2 py-1">
                      <Skeleton className="h-3 w-4/5" />
                      <Skeleton className="h-3 w-2/5" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {plan && (
              <>
                <p className="mb-3 truncate text-xs text-muted-foreground">{plan.playlistTitle}</p>
                <ul className="-mx-2 space-y-0.5">
                  {(() => {
                    let position = 0;
                    return plan.slots.flatMap((slot) => {
                      if (!slot.videos.length) {
                        return [
                          <li
                            key={slot.itemId}
                            className="mx-2 flex items-center gap-2 rounded-lg border border-dashed px-3 py-3 text-xs text-muted-foreground"
                          >
                            <Clock className="size-3.5 shrink-0" />
                            <span className="truncate">
                              {slot.label}: {slot.warning ?? "nothing found yet"}
                            </span>
                          </li>,
                        ];
                      }
                      return slot.videos.map((video) => (
                        <VideoRow
                          key={`${slot.itemId}-${video.videoId}`}
                          video={video}
                          index={position++}
                          tag={slot.kind === "fixed" ? "Fixed" : slot.label}
                          tone={slot.kind === "fixed" ? "fixed" : "daily"}
                        />
                      ));
                    });
                  })()}
                </ul>
              </>
            )}

            {plan && plan.warnings.length > 0 && showWarnings && (
              <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <ul className="flex-1 space-y-1 text-xs text-amber-900 dark:text-amber-200">
                    {plan.warnings.map((warning, index) => (
                      <li key={`${routine.id}-warning-${index}`}>{warning}</li>
                    ))}
                  </ul>
                  <button
                    onClick={() => setShowWarnings(false)}
                    className="text-xs text-amber-700/70 hover:underline dark:text-amber-300/70"
                  >
                    Hide
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>

      <CardFooter className="border-t bg-muted/30 px-5 py-3">
        <div className="flex items-center gap-1 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {listenUrl ? (
            <Button size="sm" className="shrink-0" asChild>
              <a href={listenUrl} target="_blank" rel="noreferrer">
                <Play className="size-4" />
                Listen
              </a>
            </Button>
          ) : (
            <Button size="sm" className="shrink-0" disabled>
              <Play className="size-4" />
              Listen
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0"
            onClick={() => onRun(notifyEmail)}
            disabled={busy || offToday}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <RotateCw className="size-4" />}
            <span className="hidden sm:inline">Build now</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0"
            onClick={onRefresh}
            disabled={planLoading || offToday}
            title="Read your playlist and simulate changes without writing to YouTube"
          >
            <RefreshCw className={cn("size-4", planLoading && "animate-spin")} />
            <span className="hidden sm:inline">Preview</span>
          </Button>
          <Label className="flex shrink-0 cursor-pointer items-center gap-1.5 px-1 text-xs font-normal text-muted-foreground">
            <input
              type="checkbox"
              checked={notifyEmail}
              onChange={(event) => setNotifyEmail(event.target.checked)}
              disabled={busy || offToday}
              className="size-3.5 rounded border accent-primary"
            />
            <span className="hidden sm:inline">Send email</span>
          </Label>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {playlistUrl && (
              <Button variant="ghost" size="sm" className="shrink-0" asChild>
                <a href={playlistUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-4" />
                  <span className="hidden sm:inline">YouTube</span>
                </a>
              </Button>
            )}
            <Button variant="ghost" size="sm" className="shrink-0" onClick={onEdit}>
              <Pencil className="size-4" />
              <span className="hidden sm:inline">Edit</span>
            </Button>
          </div>
        </div>
      </CardFooter>
    </Card>
  );
}
