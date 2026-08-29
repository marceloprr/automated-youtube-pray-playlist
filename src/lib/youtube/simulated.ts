import { getStore, mutateStore } from "@/lib/store";
import type { PlaylistItem, Privacy } from "@/lib/types";
import type { PlaylistMeta } from "@/lib/youtube/client";
import { YouTubeError } from "@/lib/youtube/client";

/**
 * Keeps playlists in the local store instead of on YouTube. Used until OAuth is
 * configured, so the agent's full behaviour — creating, ordering, diffing — can
 * be watched against real uploads without touching anyone's account.
 */
export class SimulatedPlaylistWriter {
  async getPlaylist(playlistId: string): Promise<PlaylistMeta | null> {
    const store = await getStore();
    const pl = store.simulated.playlists[playlistId];
    if (!pl) return null;
    const { id, title, description, privacy } = pl;
    return { id, title, description, privacy };
  }

  async createPlaylist(input: {
    title: string;
    description: string;
    privacy: Privacy;
  }): Promise<PlaylistMeta> {
    const id = `SIM${Math.random().toString(36).slice(2, 12)}`;
    await mutateStore((store) => {
      store.simulated.playlists[id] = { id, ...input, items: [] };
    });
    return { id, ...input };
  }

  async updatePlaylist(input: {
    playlistId: string;
    title: string;
    description: string;
    privacy: Privacy;
  }): Promise<void> {
    await mutateStore((store) => {
      const pl = store.simulated.playlists[input.playlistId];
      if (!pl) throw new YouTubeError(`Playlist ${input.playlistId} not found`, 404);
      pl.title = input.title;
      pl.description = input.description;
      pl.privacy = input.privacy;
    });
  }

  async listPlaylistItems(playlistId: string): Promise<PlaylistItem[]> {
    const store = await getStore();
    return store.simulated.playlists[playlistId]?.items.map((i) => ({ ...i })) ?? [];
  }

  async addPlaylistItem(playlistId: string, videoId: string, position: number): Promise<void> {
    await mutateStore((store) => {
      const pl = store.simulated.playlists[playlistId];
      if (!pl) throw new YouTubeError(`Playlist ${playlistId} not found`, 404);
      const item = { playlistItemId: `SPI${Math.random().toString(36).slice(2, 12)}`, videoId };
      pl.items.splice(Math.min(position, pl.items.length), 0, item);
    });
  }

  async removePlaylistItem(playlistItemId: string): Promise<void> {
    await mutateStore((store) => {
      for (const pl of Object.values(store.simulated.playlists)) {
        const index = pl.items.findIndex((i) => i.playlistItemId === playlistItemId);
        if (index >= 0) {
          pl.items.splice(index, 1);
          return;
        }
      }
    });
  }

  async movePlaylistItem(input: {
    playlistItemId: string;
    playlistId: string;
    videoId: string;
    position: number;
  }): Promise<void> {
    await mutateStore((store) => {
      const pl = store.simulated.playlists[input.playlistId];
      if (!pl) throw new YouTubeError(`Playlist ${input.playlistId} not found`, 404);
      const index = pl.items.findIndex((i) => i.playlistItemId === input.playlistItemId);
      if (index < 0) return;
      const [item] = pl.items.splice(index, 1);
      pl.items.splice(Math.min(input.position, pl.items.length), 0, item);
    });
  }
}
