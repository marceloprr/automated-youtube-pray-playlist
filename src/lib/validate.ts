import type { Privacy, RoutineConfig, RoutineItem, VideoRef } from "@/lib/types";

const PRIVACIES: Privacy[] = ["public", "unlisted", "private"];

function str(value: unknown, fallback: string, max = 400): string {
  return typeof value === "string" ? value.slice(0, max) : fallback;
}

function num(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function makeId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function alwaysLastFlag(input: Record<string, unknown>, existing?: RoutineItem): true | undefined {
  if (input.alwaysLast === true) return true;
  if (input.alwaysLast === false) return undefined;
  return existing?.alwaysLast ? true : undefined;
}

/** Slots marked alwaysLast stay after every other slot, in their own relative order. */
export function withAlwaysLastAtEnd<T extends { alwaysLast?: boolean }>(items: T[]): T[] {
  const head: T[] = [];
  const tail: T[] = [];
  for (const item of items) {
    if (item.alwaysLast) tail.push(item);
    else head.push(item);
  }
  return tail.length ? [...head, ...tail] : items;
}

export function sanitizeItem(raw: unknown, existing?: RoutineItem): RoutineItem | null {
  if (!raw || typeof raw !== "object") return null;
  const input = raw as Record<string, unknown>;
  const kind = input.kind === "latest" ? "latest" : input.kind === "fixed" ? "fixed" : null;
  if (!kind) return null;

  if (kind === "fixed") {
    // An empty videoId is allowed: the slot is a placeholder until one is picked.
    const videoId = str(input.videoId, existing?.kind === "fixed" ? existing.videoId : "", 64).trim();
    const incoming = input.cached as VideoRef | undefined;
    const cached =
      incoming && typeof incoming.videoId === "string" && incoming.videoId === videoId
        ? incoming
        : existing?.kind === "fixed" && existing.videoId === videoId
          ? existing.cached
          : undefined;
    const activeFrom = str(input.activeFrom, "", 10).trim();
    const activeUntil = str(input.activeUntil, "", 10).trim();
    return {
      id: str(input.id, makeId("item"), 64),
      kind: "fixed",
      label: str(input.label, "Fixed video", 120) || "Fixed video",
      videoId,
      cached,
      weekdaysOnly: input.weekdaysOnly === true ? true : undefined,
      weekendsOnly: input.weekendsOnly === true ? true : undefined,
      activeFrom: /^\d{4}-\d{2}-\d{2}$/.test(activeFrom) ? activeFrom : undefined,
      activeUntil: /^\d{4}-\d{2}-\d{2}$/.test(activeUntil) ? activeUntil : undefined,
      alwaysLast: alwaysLastFlag(input, existing),
    };
  }

  const channel = input.channel as Record<string, unknown> | undefined;
  const prevChannel = existing?.kind === "latest" ? existing.channel : undefined;
  const channelId = str(channel?.channelId, prevChannel?.channelId ?? "", 64).trim();
  const uploadsPlaylistId = str(
    channel?.uploadsPlaylistId,
    prevChannel?.uploadsPlaylistId ?? (channelId ? `UU${channelId.slice(2)}` : ""),
    64,
  ).trim();
  if (!channelId || !uploadsPlaylistId) return null;

  const titleFilter = str(input.titleFilter, "", 120).trim();
  const activeFrom = str(input.activeFrom, "", 10).trim();
  const activeUntil = str(input.activeUntil, "", 10).trim();
  const matchPreference = input.matchPreference === "oldest" ? "oldest" : "newest";
  return {
    id: str(input.id, makeId("item"), 64),
    kind: "latest",
    label: str(input.label, "Latest upload", 120) || "Latest upload",
    channel: {
      channelId,
      uploadsPlaylistId,
      title: str(channel?.title, prevChannel?.title ?? channelId, 160),
      handle: channel?.handle ? str(channel.handle, "", 80) : prevChannel?.handle,
      thumbnailUrl: channel?.thumbnailUrl
        ? str(channel.thumbnailUrl, "", 500)
        : prevChannel?.thumbnailUrl,
    },
    maxVideos: num(input.maxVideos, 1, 1, 10),
    // Up to one year — seasonal novenas often reuse last year's recordings.
    maxAgeHours: num(input.maxAgeHours, 24, 1, 8760),
    titleFilter: titleFilter || undefined,
    matchPreference: matchPreference === "newest" ? undefined : matchPreference,
    required: input.required !== false,
    weekdaysOnly: input.weekdaysOnly === true ? true : undefined,
    weekendsOnly: input.weekendsOnly === true ? true : undefined,
    activeFrom: /^\d{4}-\d{2}-\d{2}$/.test(activeFrom) ? activeFrom : undefined,
    activeUntil: /^\d{4}-\d{2}-\d{2}$/.test(activeUntil) ? activeUntil : undefined,
    alwaysLast: alwaysLastFlag(input, existing),
  };
}

export function applyRoutinePatch(routine: RoutineConfig, raw: unknown): RoutineConfig {
  const patch = (raw ?? {}) as Record<string, unknown>;
  const next: RoutineConfig = { ...routine };

  if ("name" in patch) next.name = str(patch.name, routine.name, 80) || routine.name;
  if ("enabled" in patch) next.enabled = Boolean(patch.enabled);
  if ("runAt" in patch) {
    const value = str(patch.runAt, routine.runAt, 5);
    next.runAt = /^\d{1,2}:\d{2}$/.test(value) ? value.padStart(5, "0") : routine.runAt;
  }
  if ("timezone" in patch) {
    const tz = str(patch.timezone, routine.timezone, 64);
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
      next.timezone = tz;
    } catch {
      next.timezone = routine.timezone;
    }
  }
  if ("locale" in patch) {
    const locale = str(patch.locale, routine.locale, 16);
    try {
      new Intl.DateTimeFormat(locale);
      next.locale = locale;
    } catch {
      next.locale = routine.locale;
    }
  }
  if ("playlistMode" in patch) {
    next.playlistMode = patch.playlistMode === "daily" ? "daily" : "rolling";
  }
  if ("playlistId" in patch) {
    const value = str(patch.playlistId, "", 80).trim();
    next.playlistId = value || undefined;
  }
  if ("titleTemplate" in patch) {
    next.titleTemplate = str(patch.titleTemplate, routine.titleTemplate, 150) || routine.titleTemplate;
  }
  if ("descriptionTemplate" in patch) {
    next.descriptionTemplate = str(patch.descriptionTemplate, routine.descriptionTemplate, 4000);
  }
  if ("privacy" in patch && PRIVACIES.includes(patch.privacy as Privacy)) {
    next.privacy = patch.privacy as Privacy;
  }
  if ("weekdaysOnly" in patch) {
    next.weekdaysOnly = patch.weekdaysOnly === true ? true : undefined;
  }
  if ("retryWindowHours" in patch) {
    next.retryWindowHours = num(patch.retryWindowHours, routine.retryWindowHours, 0, 12);
  }
  if ("retryUntil" in patch) {
    const value = str(patch.retryUntil, "", 5).trim();
    if (!value) next.retryUntil = undefined;
    else if (/^\d{1,2}:\d{2}$/.test(value)) next.retryUntil = value.padStart(5, "0");
  }
  if ("items" in patch && Array.isArray(patch.items)) {
    const byId = new Map(routine.items.map((i) => [i.id, i]));
    const items = patch.items
      .map((raw) => {
        const id = (raw as Record<string, unknown>)?.id;
        return sanitizeItem(raw, typeof id === "string" ? byId.get(id) : undefined);
      })
      .filter((i): i is RoutineItem => Boolean(i));
    next.items = withAlwaysLastAtEnd(items.slice(0, 20));
  }

  return next;
}
