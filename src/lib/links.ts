/**
 * YouTube turns a list of video ids into a throwaway playlist and starts
 * playing it, with no account and no saved playlist involved. Handy for
 * listening to today's selection before the agent has write access.
 */
export function adHocPlaylistUrl(videoIds: string[]): string | undefined {
  if (!videoIds.length) return undefined;
  return `https://www.youtube.com/watch_videos?video_ids=${videoIds.slice(0, 50).join(",")}`;
}

/** Simulated playlists live only in the local store and have no YouTube page. */
export function playlistUrl(playlistId: string | undefined): string | undefined {
  if (!playlistId || !playlistId.startsWith("PL")) return undefined;
  return `https://www.youtube.com/playlist?list=${playlistId}`;
}

export function watchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}
