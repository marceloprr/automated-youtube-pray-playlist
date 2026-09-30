import type { ChannelRef, PlaylistItem, Privacy, VideoRef } from "@/lib/types";
import type { PlaylistMeta, YouTubeClient } from "@/lib/youtube/client";
import { YouTubeError, formatDuration } from "@/lib/youtube/client";

const API = "https://www.googleapis.com/youtube/v3";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export type RealCredentials = {
  apiKey?: string;
  clientId?: string;
  clientSecret?: string;
  refreshToken?: string;
};

type TokenCache = { accessToken: string; expiresAt: number };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

function pickThumb(thumbnails: Json): string | undefined {
  if (!thumbnails) return undefined;
  return (
    thumbnails.medium?.url ?? thumbnails.high?.url ?? thumbnails.default?.url ?? thumbnails.standard?.url
  );
}

export class RealYouTubeClient implements YouTubeClient {
  readonly canWrite: boolean;
  private token: TokenCache | null = null;

  constructor(private readonly creds: RealCredentials) {
    this.canWrite = Boolean(creds.clientId && creds.clientSecret && creds.refreshToken);
  }

  private async accessToken(): Promise<string> {
    if (!this.canWrite) throw new YouTubeError("YouTube OAuth credentials are not configured", 401);
    if (this.token && this.token.expiresAt > Date.now() + 60_000) return this.token.accessToken;

    const res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: this.creds.clientId!,
        client_secret: this.creds.clientSecret!,
        refresh_token: this.creds.refreshToken!,
        grant_type: "refresh_token",
      }),
    });
    const body = (await res.json()) as Json;
    if (!res.ok) {
      throw new YouTubeError(
        `Could not refresh the YouTube access token: ${body.error_description ?? body.error ?? res.statusText}`,
        res.status,
      );
    }
    this.token = {
      accessToken: body.access_token as string,
      expiresAt: Date.now() + Number(body.expires_in ?? 3600) * 1000,
    };
    return this.token.accessToken;
  }

  private async request(
    path: string,
    init: { method?: string; params?: Record<string, string>; body?: unknown; write?: boolean } = {},
  ): Promise<Json> {
    const { method = "GET", params = {}, body, write = false } = init;
    const url = new URL(`${API}/${path}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);

    const headers: Record<string, string> = { accept: "application/json" };
    if (write || !this.creds.apiKey) {
      headers.authorization = `Bearer ${await this.accessToken()}`;
    } else {
      url.searchParams.set("key", this.creds.apiKey);
    }
    if (body !== undefined) headers["content-type"] = "application/json";

    const res = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    if (res.status === 204) return {};
    const json = (await res.json().catch(() => ({}))) as Json;
    if (!res.ok) {
      const reason = json?.error?.errors?.[0]?.reason;
      const message = json?.error?.message ?? res.statusText;
      throw new YouTubeError(reason ? `${message} (${reason})` : message, res.status);
    }
    return json;
  }

  async listUploads(uploadsPlaylistId: string, limit: number): Promise<VideoRef[]> {
    const target = Math.max(1, limit);
    const items: VideoRef[] = [];
    let pageToken: string | undefined;

    while (items.length < target) {
      const params: Record<string, string> = {
        part: "snippet,contentDetails",
        playlistId: uploadsPlaylistId,
        maxResults: String(Math.min(50, target - items.length)),
      };
      if (pageToken) params.pageToken = pageToken;

      const json = await this.request("playlistItems", { params });
      for (const item of json.items ?? []) {
        items.push({
          videoId: item.contentDetails?.videoId ?? item.snippet?.resourceId?.videoId,
          title: item.snippet?.title ?? "Untitled",
          channelTitle: item.snippet?.videoOwnerChannelTitle ?? item.snippet?.channelTitle ?? "",
          publishedAt:
            item.contentDetails?.videoPublishedAt ??
            item.snippet?.publishedAt ??
            new Date(0).toISOString(),
          thumbnailUrl: pickThumb(item.snippet?.thumbnails),
        });
      }

      pageToken = typeof json.nextPageToken === "string" ? json.nextPageToken : undefined;
      if (!pageToken || !(json.items ?? []).length) break;
    }

    const withDuration = await this.attachDurations(items.filter((v) => v.videoId).slice(0, target));
    return withDuration.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }

  private async attachDurations(videos: VideoRef[]): Promise<VideoRef[]> {
    if (!videos.length) return videos;
    try {
      const json = await this.request("videos", {
        params: { part: "contentDetails", id: videos.map((v) => v.videoId).join(",") },
      });
      const durations = new Map<string, string | undefined>(
        (json.items ?? []).map((i: Json) => [i.id as string, formatDuration(i.contentDetails?.duration)]),
      );
      return videos.map((v) => ({ ...v, durationLabel: durations.get(v.videoId) }));
    } catch {
      return videos;
    }
  }

  async getVideos(videoIds: string[]): Promise<VideoRef[]> {
    if (!videoIds.length) return [];
    const json = await this.request("videos", {
      params: { part: "snippet,contentDetails", id: videoIds.slice(0, 50).join(",") },
    });
    const byId = new Map<string, VideoRef>(
      (json.items ?? []).map((item: Json) => [
        item.id as string,
        {
          videoId: item.id,
          title: item.snippet?.title ?? "Untitled",
          channelTitle: item.snippet?.channelTitle ?? "",
          publishedAt: item.snippet?.publishedAt ?? new Date(0).toISOString(),
          thumbnailUrl: pickThumb(item.snippet?.thumbnails),
          durationLabel: formatDuration(item.contentDetails?.duration),
        } satisfies VideoRef,
      ]),
    );
    return videoIds.flatMap((id) => {
      const hit = byId.get(id);
      return hit ? [hit] : [];
    });
  }

  async resolveChannel(query: string): Promise<ChannelRef | null> {
    const raw = query.trim();
    const params: Record<string, string> = { part: "snippet,contentDetails" };

    const urlMatch = /youtube\.com\/(channel\/(UC[\w-]{20,})|(@[\w.-]+))/i.exec(raw);
    const handle = urlMatch?.[3] ?? (raw.startsWith("@") ? raw : undefined);
    const channelId = urlMatch?.[2] ?? (/^UC[\w-]{20,}$/.test(raw) ? raw : undefined);

    if (channelId) params.id = channelId;
    else if (handle) params.forHandle = handle;
    else params.forHandle = `@${raw.replace(/^@/, "")}`;

    let json = await this.request("channels", { params }).catch(() => ({ items: [] }));
    if (!json.items?.length && !channelId) {
      const search = await this.request("search", {
        params: { part: "snippet", type: "channel", q: raw, maxResults: "1" },
      }).catch(() => ({ items: [] }));
      const found = search.items?.[0]?.snippet?.channelId ?? search.items?.[0]?.id?.channelId;
      if (!found) return null;
      json = await this.request("channels", {
        params: { part: "snippet,contentDetails", id: found },
      });
    }

    const item = json.items?.[0];
    if (!item) return null;
    return {
      channelId: item.id,
      title: item.snippet?.title ?? item.id,
      handle: item.snippet?.customUrl,
      uploadsPlaylistId: item.contentDetails?.relatedPlaylists?.uploads ?? `UU${item.id.slice(2)}`,
      thumbnailUrl: pickThumb(item.snippet?.thumbnails),
    };
  }

  async getPlaylist(playlistId: string): Promise<PlaylistMeta | null> {
    const json = await this.request("playlists", {
      params: { part: "snippet,status", id: playlistId },
    }).catch(() => ({ items: [] }));
    const item = json.items?.[0];
    if (!item) return null;
    return {
      id: item.id,
      title: item.snippet?.title ?? "",
      description: item.snippet?.description ?? "",
      privacy: (item.status?.privacyStatus ?? "unlisted") as Privacy,
    };
  }

  async createPlaylist(input: {
    title: string;
    description: string;
    privacy: Privacy;
  }): Promise<PlaylistMeta> {
    const json = await this.request("playlists", {
      method: "POST",
      write: true,
      params: { part: "snippet,status" },
      body: {
        snippet: { title: input.title, description: input.description },
        status: { privacyStatus: input.privacy },
      },
    });
    return { id: json.id, ...input };
  }

  async updatePlaylist(input: {
    playlistId: string;
    title: string;
    description: string;
    privacy: Privacy;
  }): Promise<void> {
    await this.request("playlists", {
      method: "PUT",
      write: true,
      params: { part: "snippet,status" },
      body: {
        id: input.playlistId,
        snippet: { title: input.title, description: input.description },
        status: { privacyStatus: input.privacy },
      },
    });
  }

  async listPlaylistItems(playlistId: string): Promise<PlaylistItem[]> {
    const out: PlaylistItem[] = [];
    let pageToken: string | undefined;
    do {
      const json = await this.request("playlistItems", {
        params: {
          part: "id,contentDetails",
          playlistId,
          maxResults: "50",
          ...(pageToken ? { pageToken } : {}),
        },
      });
      for (const item of json.items ?? []) {
        out.push({ playlistItemId: item.id, videoId: item.contentDetails?.videoId });
      }
      pageToken = json.nextPageToken;
    } while (pageToken && out.length < 200);
    return out.filter((i) => i.videoId);
  }

  async addPlaylistItem(playlistId: string, videoId: string, position: number): Promise<void> {
    await this.request("playlistItems", {
      method: "POST",
      write: true,
      params: { part: "snippet" },
      body: {
        snippet: { playlistId, position, resourceId: { kind: "youtube#video", videoId } },
      },
    });
  }

  async removePlaylistItem(playlistItemId: string): Promise<void> {
    await this.request("playlistItems", {
      method: "DELETE",
      write: true,
      params: { id: playlistItemId },
    });
  }

  async movePlaylistItem(input: {
    playlistItemId: string;
    playlistId: string;
    videoId: string;
    position: number;
  }): Promise<void> {
    await this.request("playlistItems", {
      method: "PUT",
      write: true,
      params: { part: "snippet" },
      body: {
        id: input.playlistItemId,
        snippet: {
          playlistId: input.playlistId,
          position: input.position,
          resourceId: { kind: "youtube#video", videoId: input.videoId },
        },
      },
    });
  }
}
