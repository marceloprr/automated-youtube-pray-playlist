import { getStore, mutateStore, recordRun } from "@/lib/store";
import { formatLongDate, localDateKey, runsOnDay } from "@/lib/time";
import type {
  PlaylistItem,
  PlaylistOp,
  ReconcileSnapshot,
  ResolvedSlot,
  RoutineConfig,
  RoutinePlan,
  Run,
  RunStatus,
  RunTrigger,
  VideoRef,
} from "@/lib/types";
import type { PlaylistMeta, YouTubeClient } from "@/lib/youtube/client";
import { matchesTitleFilter, sumDurationLabels } from "@/lib/youtube/client";
import { getYouTubeClient } from "@/lib/youtube";

/** How many recent uploads to scan for a typical "newest" daily slot. */
const UPLOAD_SCAN_SIZE = 25;
/** Deeper scan when preferring the oldest match (e.g. last year's novena). */
const UPLOAD_SCAN_SIZE_OLDEST = 300;

function renderTemplate(
  template: string,
  ctx: { routine: RoutineConfig; now: Date; videos: VideoRef[] },
): string {
  const { routine, now, videos } = ctx;
  const locale = routine.locale || "pt-BR";
  const tracklist = videos.map((v, i) => `${i + 1}. ${v.title}`).join("\n");
  const timestamp = new Intl.DateTimeFormat(locale, {
    timeZone: routine.timezone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(now);
  const duration = sumDurationLabels(videos.map((v) => v.durationLabel)) ?? "";

  return template
    .replaceAll("{date}", formatLongDate(now, routine.timezone, locale))
    .replaceAll("{date_short}", localDateKey(now, routine.timezone))
    .replaceAll(
      "{weekday}",
      new Intl.DateTimeFormat(locale, { timeZone: routine.timezone, weekday: "long" }).format(now),
    )
    .replaceAll("{routine}", routine.name)
    .replaceAll("{count}", String(videos.length))
    .replaceAll("{duration}", duration)
    .replaceAll("{tracklist}", tracklist)
    .replaceAll("{timestamp}", timestamp)
    .replace(/\s{2,}/g, " ")
    .replace(/\(\s*\)/g, "")
    .trim();
}

/** Fill missing duration labels so playlist titles can show a total length. */
async function enrichDurations(client: YouTubeClient, videos: VideoRef[]): Promise<VideoRef[]> {
  const missing = videos.filter((v) => !v.durationLabel).map((v) => v.videoId);
  if (!missing.length) return videos;
  try {
    const fetched = await client.getVideos(missing);
    const byId = new Map(fetched.map((v) => [v.videoId, v]));
    return videos.map((video) => {
      if (video.durationLabel) return video;
      const hit = byId.get(video.videoId);
      return hit?.durationLabel ? { ...video, durationLabel: hit.durationLabel } : video;
    });
  } catch {
    return videos;
  }
}

/** Resolve every slot in the routine into the concrete videos for today. */
export async function planRoutine(
  routine: RoutineConfig,
  client: YouTubeClient = getYouTubeClient(),
  now: Date = new Date(),
): Promise<RoutinePlan & { blocking: boolean }> {
  const slots: ResolvedSlot[] = [];
  const warnings: string[] = [];
  let blocking = false;

  for (const item of routine.items) {
    if (!runsOnDay(item, routine.timezone, now)) continue;

    if (item.kind === "fixed") {
      if (!item.videoId) {
        slots.push({
          itemId: item.id,
          label: item.label,
          kind: "fixed",
          videos: [],
          warning: "No video chosen yet",
        });
        continue;
      }

      let video: VideoRef | undefined;
      try {
        [video] = await client.getVideos([item.videoId]);
      } catch {
        video = undefined;
      }
      if (!video) {
        video = item.cached;
        if (!video) {
          warnings.push(`"${item.label}": video ${item.videoId} could not be loaded.`);
        }
      }
      slots.push({
        itemId: item.id,
        label: item.label,
        kind: "fixed",
        videos: video ? [video] : [],
        warning: video ? undefined : "Video not found",
      });
      continue;
    }

    let uploads: VideoRef[] = [];
    let fetchError: string | undefined;
    const preferOldest = item.matchPreference === "oldest";
    const scanSize = preferOldest ? UPLOAD_SCAN_SIZE_OLDEST : UPLOAD_SCAN_SIZE;
    try {
      uploads = await client.listUploads(item.channel.uploadsPlaylistId, scanSize);
    } catch (error) {
      fetchError = error instanceof Error ? error.message : String(error);
    }

    const cutoff = now.getTime() - item.maxAgeHours * 3_600_000;
    const matched = uploads
      .filter((v) => new Date(v.publishedAt).getTime() >= cutoff)
      .filter((v) => matchesTitleFilter(v.title, item.titleFilter))
      // listUploads returns newest-first; reverse when the slot wants the oldest match.
      .sort((a, b) =>
        preferOldest
          ? a.publishedAt.localeCompare(b.publishedAt)
          : b.publishedAt.localeCompare(a.publishedAt),
      );
    const fresh = matched.slice(0, Math.max(1, item.maxVideos));

    let warning: string | undefined;
    if (fetchError) {
      warning = `Could not read ${item.channel.title}: ${fetchError}`;
      warnings.push(warning);
      if (item.required) blocking = true;
    } else if (!fresh.length) {
      warning = `No upload from ${item.channel.title} in the last ${item.maxAgeHours}h${
        item.titleFilter ? ` matching "${item.titleFilter}"` : ""
      }.`;
      warnings.push(warning);
      if (item.required) blocking = true;
    } else if (fresh.length < item.maxVideos) {
      warning = `Found ${fresh.length} of ${item.maxVideos} expected uploads.`;
      warnings.push(`"${item.label}": ${warning}`);
    }

    slots.push({ itemId: item.id, label: item.label, kind: "latest", videos: fresh, warning });
  }

  // alwaysLast slots play after everything else that runs today, even when a
  // later edit appends a novena after them in the routine list.
  const alwaysLast = new Set(routine.items.filter((item) => item.alwaysLast).map((item) => item.id));
  const orderedSlots = alwaysLast.size
    ? [
        ...slots.filter((slot) => !alwaysLast.has(slot.itemId)),
        ...slots.filter((slot) => alwaysLast.has(slot.itemId)),
      ]
    : slots;

  const seen = new Set<string>();
  const videos: VideoRef[] = [];
  for (const slot of orderedSlots) {
    for (const video of slot.videos) {
      if (seen.has(video.videoId)) continue;
      seen.add(video.videoId);
      videos.push(video);
    }
  }

  const withDurations = await enrichDurations(client, videos);
  if (withDurations !== videos) {
    const byId = new Map(withDurations.map((v) => [v.videoId, v]));
    for (const slot of orderedSlots) {
      slot.videos = slot.videos.map((video) => byId.get(video.videoId) ?? video);
    }
  }

  return {
    routineId: routine.id,
    routineName: routine.name,
    generatedAt: now.toISOString(),
    localDate: localDateKey(now, routine.timezone),
    playlistTitle: renderTemplate(routine.titleTemplate, { routine, now, videos: withDurations }),
    playlistDescription: renderTemplate(routine.descriptionTemplate, {
      routine,
      now,
      videos: withDurations,
    }),
    slots: orderedSlots,
    videos: withDurations,
    warnings,
    blocking,
  };
}

type ReconcileContext = {
  titleById: Map<string, string>;
  slotByVideoId: Map<string, { label: string; kind: ResolvedSlot["kind"] }>;
};

function buildReconcileContext(plan: RoutinePlan): ReconcileContext {
  const titleById = new Map<string, string>();
  const slotByVideoId = new Map<string, { label: string; kind: ResolvedSlot["kind"] }>();
  for (const slot of plan.slots) {
    for (const video of slot.videos) {
      titleById.set(video.videoId, video.title);
      slotByVideoId.set(video.videoId, { label: slot.label, kind: slot.kind });
    }
  }
  return { titleById, slotByVideoId };
}

function slotReason(
  slot: { label: string; kind: ResolvedSlot["kind"] } | undefined,
): string {
  if (!slot) return "today's plan";
  return slot.kind === "fixed" ? `pinned slot "${slot.label}"` : `daily slot "${slot.label}"`;
}

function videoLabel(videoId: string, context: ReconcileContext): string {
  return context.titleById.get(videoId) ?? videoId;
}

function buildReconcileSnapshot(
  current: PlaylistItem[],
  desiredVideoIds: string[],
  context: ReconcileContext,
): ReconcileSnapshot {
  return {
    current: current.map((item, position) => ({
      videoId: item.videoId,
      title: context.titleById.get(item.videoId),
      position,
    })),
    desired: desiredVideoIds.map((videoId, position) => ({
      videoId,
      title: context.titleById.get(videoId),
      position,
      slotLabel: context.slotByVideoId.get(videoId)?.label,
    })),
  };
}

/**
 * Minimal set of add/remove/move operations that turns `current` into
 * `desiredVideoIds`, simulated against a working copy so dry runs are exact.
 */
export function reconcile(
  current: PlaylistItem[],
  desiredVideoIds: string[],
  context?: ReconcileContext,
): { ops: PlaylistOp[]; removals: PlaylistItem[]; final: string[] } {
  const working = current.map((i) => ({ ...i }));
  const ops: PlaylistOp[] = [];
  const removals: PlaylistItem[] = [];

  const wanted = new Map<string, number>();
  for (const id of desiredVideoIds) wanted.set(id, (wanted.get(id) ?? 0) + 1);

  for (let i = working.length - 1; i >= 0; i -= 1) {
    const budget = wanted.get(working[i].videoId) ?? 0;
    if (budget > 0) {
      wanted.set(working[i].videoId, budget - 1);
    } else {
      removals.push(working[i]);
      const videoId = working[i].videoId;
      const title = context ? videoLabel(videoId, context) : undefined;
      const inPlan = context?.slotByVideoId.has(videoId);
      const reason = inPlan
        ? `duplicate — only one copy needed in today's plan`
        : `not in today's plan — no longer required`;
      ops.push({
        action: "remove",
        videoId,
        title,
        from: i,
        reason,
      });
      working.splice(i, 1);
    }
  }

  desiredVideoIds.forEach((videoId, target) => {
    const at = working.findIndex((item, index) => index >= target && item.videoId === videoId);
    if (at === -1) {
      working.splice(target, 0, { playlistItemId: `pending-${target}-${videoId}`, videoId });
      const title = context ? videoLabel(videoId, context) : undefined;
      const slot = context?.slotByVideoId.get(videoId);
      ops.push({
        action: "add",
        videoId,
        title,
        to: target,
        reason: `missing at position ${target + 1} — required by ${slotReason(slot)}`,
      });
      return;
    }
    if (at === target) {
      const title = context ? videoLabel(videoId, context) : undefined;
      ops.push({
        action: "keep",
        videoId,
        title,
        to: target,
        reason: `already at position ${target + 1}`,
      });
      return;
    }
    const [item] = working.splice(at, 1);
    working.splice(target, 0, item);
    const title = context ? videoLabel(videoId, context) : undefined;
    ops.push({
      action: "move",
      videoId,
      title,
      from: at,
      to: target,
      reason: `wrong position — was ${at + 1}, should be ${target + 1}`,
    });
  });

  return { ops, removals, final: working.map((i) => i.videoId) };
}

/** Drop playlist rows that exceed the desired multiset (duplicates, stale dailies). */
function extrasToRemove(live: PlaylistItem[], desiredVideoIds: string[]): PlaylistItem[] {
  const needed = new Map<string, number>();
  for (const id of desiredVideoIds) needed.set(id, (needed.get(id) ?? 0) + 1);

  const extras: PlaylistItem[] = [];
  for (let i = live.length - 1; i >= 0; i -= 1) {
    const item = live[i];
    const count = needed.get(item.videoId) ?? 0;
    if (count > 0) {
      needed.set(item.videoId, count - 1);
    } else {
      extras.push(item);
    }
  }
  return extras;
}

/**
 * Apply reconcile results to YouTube. Finds each desired video anywhere in the
 * playlist before adding — YouTube duplicates on insert when the video already
 * exists at another position (e.g. Couraça still at index 1 after slot 0 changes).
 */
async function applyPlaylistChanges(
  client: YouTubeClient,
  playlistId: string,
  removals: PlaylistItem[],
  desiredVideoIds: string[],
): Promise<void> {
  for (const item of removals) {
    await client.removePlaylistItem(item.playlistItemId);
  }

  for (let target = 0; target < desiredVideoIds.length; target += 1) {
    const videoId = desiredVideoIds[target];
    let live = await client.listPlaylistItems(playlistId);

    if (live[target]?.videoId === videoId) continue;

    const at = live.findIndex((item) => item.videoId === videoId);
    if (at === -1) {
      await client.addPlaylistItem(playlistId, videoId, target);
    } else {
      await client.movePlaylistItem({
        playlistItemId: live[at].playlistItemId,
        playlistId,
        videoId,
        position: target,
      });
    }
  }

  const live = await client.listPlaylistItems(playlistId);
  for (const item of extrasToRemove(live, desiredVideoIds)) {
    await client.removePlaylistItem(item.playlistItemId);
  }
}

/**
 * Remember the title and thumbnail of pinned videos so the dashboard renders
 * them instantly, and keeps rendering them if YouTube is unreachable.
 */
async function cacheFixedVideos(routineId: string, plan: RoutinePlan): Promise<void> {
  const resolved = new Map(
    plan.slots
      .filter((slot) => slot.kind === "fixed" && slot.videos.length)
      .map((slot) => [slot.itemId, slot.videos[0]]),
  );
  if (!resolved.size) return;

  await mutateStore((store) => {
    const routine = store.config.routines.find((r) => r.id === routineId);
    if (!routine) return;
    for (const item of routine.items) {
      const video = resolved.get(item.id);
      if (item.kind === "fixed" && video && item.cached?.videoId !== video.videoId) {
        item.cached = video;
      }
    }
  });
}

export type SyncOptions = {
  trigger?: RunTrigger;
  dryRun?: boolean;
  now?: Date;
  client?: YouTubeClient;
};

export async function syncRoutine(routineId: string, options: SyncOptions = {}): Promise<Run> {
  const { trigger = "manual", dryRun = false, now = new Date() } = options;
  const client = options.client ?? getYouTubeClient();
  const store = await getStore();
  const routine = store.config.routines.find((r) => r.id === routineId);
  if (!routine) throw new Error(`Unknown routine "${routineId}"`);

  const startedAt = now.toISOString();
  const base = {
    id: `run_${now.getTime().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    routineId: routine.id,
    routineName: routine.name,
    startedAt,
    trigger,
    dryRun,
  };

  const finish = async (run: Run): Promise<Run> => {
    await recordRun(run);
    if (!dryRun) {
      await mutateStore((s) => {
        const r = s.config.routines.find((x) => x.id === routineId);
        if (!r) return;
        r.lastRunAt = run.finishedAt;
        r.lastRunStatus = run.status;
        if (
          run.status === "success" ||
          (run.status === "partial" && !run.awaitingUpload && run.videos.length > 0)
        ) {
          r.lastSuccessAt = run.finishedAt;
        }
      });
    }
    return run;
  };

  try {
    const plan = await planRoutine(routine, client, now);
    await cacheFixedVideos(routineId, plan);

    if (!plan.videos.length) {
      return finish({
        ...base,
        finishedAt: new Date().toISOString(),
        status: "partial",
        videos: [],
        ops: [],
        warnings: [...plan.warnings, "Nothing to publish: no videos resolved."],
        awaitingUpload: plan.blocking,
      });
    }

    const publishWarnings = plan.blocking
      ? [...plan.warnings, "Some slots are still empty — published what is available and will retry."]
      : plan.warnings;

    if (!client.canWrite) {
      return finish({
        ...base,
        finishedAt: new Date().toISOString(),
        status: "failed",
        videos: plan.videos,
        ops: [],
        warnings: plan.warnings,
        error:
          "YouTube is connected read-only. Add YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET and YOUTUBE_REFRESH_TOKEN to let the agent write playlists.",
      });
    }

    const ops: PlaylistOp[] = [];
    const dailyKey = `${routine.id}:${plan.localDate}`;
    let playlistId =
      routine.playlistMode === "daily" ? store.createdPlaylists[dailyKey] : routine.playlistId;

    let existing: PlaylistMeta | null = null;
    if (playlistId) {
      existing = await client.getPlaylist(playlistId);
      if (!existing) playlistId = undefined;
    }

    if (!playlistId) {
      if (dryRun) {
        ops.push({ action: "create-playlist", title: plan.playlistTitle });
      } else {
        const created = await client.createPlaylist({
          title: plan.playlistTitle,
          description: plan.playlistDescription,
          privacy: routine.privacy,
        });
        playlistId = created.id;
        existing = created;
        ops.push({ action: "create-playlist", title: plan.playlistTitle });
        await mutateStore((s) => {
          const r = s.config.routines.find((x) => x.id === routineId);
          if (r) r.playlistId = created.id;
          s.createdPlaylists[dailyKey] = created.id;
        });
      }
    }

    const current = playlistId ? await client.listPlaylistItems(playlistId) : [];
    const desired = plan.videos.map((v) => v.videoId);
    const reconcileContext = buildReconcileContext(plan);
    const unknownIds = current
      .map((item) => item.videoId)
      .filter((videoId) => !reconcileContext.titleById.has(videoId));
    if (unknownIds.length) {
      try {
        const fetched = await client.getVideos(unknownIds);
        for (const video of fetched) reconcileContext.titleById.set(video.videoId, video.title);
      } catch {
        // Titles for removed videos are optional; IDs are still logged.
      }
    }
    const reconcileSnapshot = buildReconcileSnapshot(current, desired, reconcileContext);
    const { ops: diffOps, removals } = reconcile(current, desired, reconcileContext);
    ops.push(...diffOps);

    const itemsChanged = diffOps.some((op) => op.action !== "keep");
    const metadataChanged = Boolean(
      existing &&
        (existing.title !== plan.playlistTitle || existing.privacy !== routine.privacy),
    );
    const playlistChanged =
      itemsChanged ||
      metadataChanged ||
      ops.some((op) => op.action === "create-playlist");

    if (!dryRun && playlistId && existing && !playlistChanged) {
      const status: RunStatus = plan.blocking || plan.warnings.length ? "partial" : "success";
      return finish({
        ...base,
        finishedAt: new Date().toISOString(),
        status,
        changed: false,
        playlistId,
        playlistTitle: plan.playlistTitle,
        playlistUrl: `https://www.youtube.com/playlist?list=${playlistId}`,
        videos: plan.videos,
        reconcile: reconcileSnapshot,
        ops: [
          {
            action: "keep",
            title: "Already up to date",
            reason: "playlist already matches today's plan — no add/remove/move needed",
          },
        ],
        warnings: publishWarnings,
        awaitingUpload: plan.blocking,
      });
    }

    // A scheduled job may retry several times a day; when nothing about the
    // selection changed there is no reason to rewrite the playlist metadata.
    if (!dryRun && playlistId && existing) {
      const titleChanged = existing.title !== plan.playlistTitle;
      const privacyChanged = existing.privacy !== routine.privacy;
      if (titleChanged || privacyChanged || itemsChanged) {
        await client.updatePlaylist({
          playlistId,
          title: plan.playlistTitle,
          description: plan.playlistDescription,
          privacy: routine.privacy,
        });
      }
    }

    if (!dryRun && playlistId) {
      await applyPlaylistChanges(client, playlistId, removals, desired);
    }

    const changed = playlistChanged;
    const status: RunStatus = plan.blocking || plan.warnings.length ? "partial" : "success";

    return finish({
      ...base,
      finishedAt: new Date().toISOString(),
      status,
      changed,
      playlistId,
      playlistTitle: plan.playlistTitle,
      playlistUrl: playlistId ? `https://www.youtube.com/playlist?list=${playlistId}` : undefined,
      videos: plan.videos,
      reconcile: reconcileSnapshot,
      ops: changed
        ? ops
        : [
            {
              action: "keep",
              title: "Already up to date",
              reason: "playlist already matches today's plan — no add/remove/move needed",
            },
          ],
      warnings: publishWarnings,
      awaitingUpload: plan.blocking,
    });
  } catch (error) {
    return finish({
      ...base,
      finishedAt: new Date().toISOString(),
      status: "failed",
      videos: [],
      ops: [],
      warnings: [],
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
