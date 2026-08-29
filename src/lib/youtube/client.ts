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
  const mm = hours ? String(minutes).padStart(2, "0") : String(minutes);
  return `${hours ? `${hours}:` : ""}${mm}:${String(seconds).padStart(2, "0")}`;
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
