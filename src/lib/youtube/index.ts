import type { ChannelRef, PlaylistItem, Privacy, ReadSource, VideoRef, WriteTarget } from "@/lib/types";
import type { PlaylistMeta, YouTubeClient } from "@/lib/youtube/client";
import { FeedReader } from "@/lib/youtube/feed";
import { RealYouTubeClient } from "@/lib/youtube/real";
import { SimulatedPlaylistWriter } from "@/lib/youtube/simulated";

export type { YouTubeClient } from "@/lib/youtube/client";

type Reader = Pick<YouTubeClient, "listUploads" | "getVideos" | "resolveChannel">;
type Writer = Pick<
  YouTubeClient,
  | "getPlaylist"
  | "createPlaylist"
  | "updatePlaylist"
  | "listPlaylistItems"
  | "addPlaylistItem"
  | "removePlaylistItem"
  | "movePlaylistItem"
>;

/** Reads and writes can come from different places, so they are paired here. */
class SplitClient implements YouTubeClient {
  constructor(
    private readonly reader: Reader,
    private readonly writer: Writer,
    readonly readSource: ReadSource,
    readonly writeTarget: WriteTarget,
  ) {}

  get canWrite() {
    return true;
  }

  listUploads(uploadsPlaylistId: string, limit: number): Promise<VideoRef[]> {
    return this.reader.listUploads(uploadsPlaylistId, limit);
  }
  getVideos(videoIds: string[]): Promise<VideoRef[]> {
    return this.reader.getVideos(videoIds);
  }
  resolveChannel(query: string): Promise<ChannelRef | null> {
    return this.reader.resolveChannel(query);
  }
  getPlaylist(playlistId: string): Promise<PlaylistMeta | null> {
    return this.writer.getPlaylist(playlistId);
  }
  createPlaylist(input: { title: string; description: string; privacy: Privacy }): Promise<PlaylistMeta> {
    return this.writer.createPlaylist(input);
  }
  updatePlaylist(input: {
    playlistId: string;
    title: string;
    description: string;
    privacy: Privacy;
  }): Promise<void> {
    return this.writer.updatePlaylist(input);
  }
  listPlaylistItems(playlistId: string): Promise<PlaylistItem[]> {
    return this.writer.listPlaylistItems(playlistId);
  }
  addPlaylistItem(playlistId: string, videoId: string, position: number): Promise<void> {
    return this.writer.addPlaylistItem(playlistId, videoId, position);
  }
  removePlaylistItem(playlistItemId: string): Promise<void> {
    return this.writer.removePlaylistItem(playlistItemId);
  }
  movePlaylistItem(input: {
    playlistItemId: string;
    playlistId: string;
    videoId: string;
    position: number;
  }): Promise<void> {
    return this.writer.movePlaylistItem(input);
  }
}

export function credentialStatus() {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  const clientId = process.env.YOUTUBE_CLIENT_ID?.trim();
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN?.trim();
  const oauth = Boolean(clientId && clientSecret && refreshToken);
  return {
    hasApiKey: Boolean(apiKey),
    hasOAuth: oauth,
    // The API is only worth the quota when a key or a token is available;
    // otherwise the public Atom feed gives the same uploads for free.
    readSource: (apiKey || oauth ? "api" : "feed") as ReadSource,
    writeTarget: (oauth ? "youtube" : "simulated") as WriteTarget,
    creds: { apiKey, clientId, clientSecret, refreshToken },
  };
}

export function getYouTubeClient(): YouTubeClient {
  const status = credentialStatus();
  const api = status.readSource === "api" ? new RealYouTubeClient(status.creds) : null;
  return new SplitClient(
    api ?? new FeedReader(),
    status.writeTarget === "youtube" ? api! : new SimulatedPlaylistWriter(),
    status.readSource,
    status.writeTarget,
  );
}
