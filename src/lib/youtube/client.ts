import type { ChannelRef, PlaylistItem, Privacy, VideoRef } from "@/lib/types";

export type PlaylistMeta = {
  id: string;
  title: string;
  description: string;
  privacy: Privacy;
};

export interface YouTubeClient {
  readonly canWrite: boolean;

  listUploads(uploadsPlaylistId: string, limit: number): Promise<VideoRef[]>;
  getVideos(videoIds: string[]): Promise<VideoRef[]>;
  resolveChannel(query: string): Promise<ChannelRef | null>;

  getPlaylist(playlistId: string): Promise<PlaylistMeta | null>;
  createPlaylist(input: {
    title: string;
    description: string;
    privacy: Privacy;
  }): Promise<PlaylistMeta>;
  updatePlaylist(input: {
    playlistId: string;
    title: string;
    description: string;
    privacy: Privacy;
  }): Promise<void>;

  listPlaylistItems(playlistId: string): Promise<PlaylistItem[]>;
  addPlaylistItem(playlistId: string, videoId: string, position: number): Promise<void>;
  removePlaylistItem(playlistItemId: string): Promise<void>;
  movePlaylistItem(input: {
    playlistItemId: string;
    playlistId: string;
    videoId: string;
    position: number;
  }): Promise<void>;
}

export class YouTubeError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "YouTubeError";
  }
}

/** "PT1H2M3S" -> "1:02:03" */
export function formatDuration(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  const m = /^P(?:\d+D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!m) return undefined;
  const hours = Number(m[1] ?? 0);
  const minutes = Number(m[2] ?? 0);
  const seconds = Number(m[3] ?? 0);
  return formatDurationSeconds(hours * 3600 + minutes * 60 + seconds);
}

/** Seconds → "4:32" or "1:05:03". */
export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = hours ? String(minutes).padStart(2, "0") : String(minutes);
  return `${hours ? `${hours}:` : ""}${mm}:${String(seconds).padStart(2, "0")}`;
}

/** Parse "4:32" / "1:05:03" labels back to seconds. */
export function parseDurationLabel(label: string | undefined): number | undefined {
  if (!label) return undefined;
  const parts = label.trim().split(":").map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return undefined;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return undefined;
}

/** Sum `durationLabel` values; returns undefined when none are known. */
export function sumDurationLabels(labels: Array<string | undefined>): string | undefined {
  let total = 0;
  let any = false;
  for (const label of labels) {
    const seconds = parseDurationLabel(label);
    if (seconds === undefined) continue;
    total += seconds;
    any = true;
  }
  return any ? formatDurationSeconds(total) : undefined;
}

/** Lowercase and strip accents, so "Manhã" also matches a title spelled "Manha". */
function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function matchesTitleFilter(title: string, filter?: string): boolean {
  const raw = filter?.trim();
  if (!raw) return true;
  const asRegex = /^\/(.*)\/([gimsuy]*)$/.exec(raw);
  if (asRegex) {
    try {
      return new RegExp(asRegex[1], asRegex[2].replace("g", "")).test(title);
    } catch {
      return true;
    }
  }
  return fold(title).includes(fold(raw));
}
