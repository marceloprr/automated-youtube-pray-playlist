import type { RoutinePlan, Run, RunStatus } from "@/lib/types";

/** Build an Activity log entry from a channel-only playlist preview (no YouTube write). */
export function previewRunFromPlan(plan: RoutinePlan): Run {
  const emptySlots = plan.slots.filter((slot) => !slot.videos.length);
  const warnings = [
    ...plan.warnings,
    ...emptySlots.map((slot) => `${slot.label}: ${slot.warning ?? "nothing found yet"}`),
  ];

  let position = 0;
  const ops = plan.slots.flatMap((slot) =>
    slot.videos.map((video) => {
      const to = position++;
      return {
        action: "add" as const,
        videoId: video.videoId,
        title: video.title,
        to,
        reason: slot.label,
      };
    }),
  );

  const status: RunStatus =
    warnings.length > 0 ? "partial" : plan.videos.length > 0 ? "success" : "partial";

  return {
    id: `preview_${plan.routineId}_${Date.now().toString(36)}`,
    routineId: plan.routineId,
    routineName: plan.routineName,
    startedAt: plan.generatedAt,
    finishedAt: plan.generatedAt,
    trigger: "manual",
    dryRun: true,
    status,
    playlistTitle: plan.playlistTitle,
    videos: plan.videos,
    ops,
    warnings,
    changed: false,
  };
}
