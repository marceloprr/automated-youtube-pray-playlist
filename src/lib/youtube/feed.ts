import type { ChannelRef, VideoRef } from "@/lib/types";
import { YouTubeError } from "@/lib/youtube/client";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

/**
 * Reads YouTube through its public surfaces — the per-channel Atom feed, oEmbed
 * and the channel page — so the agent can find today's video without an API key
 * or a quota. Everything here is read-only.
 */
export class FeedReader {
  private async text(url: string, accept: string): Promise<string> {
    const res = await fetch(url, {
      headers: { "user-agent": UA, accept, "accept-language": "pt-BR,pt;q=0.9,en;q=0.8" },
      cache: "no-store",
    });
    if (!res.ok) throw new YouTubeError(`YouTube returned ${res.status} for ${url}`, res.status);
    return res.text();
  }

  async listUploads(uploadsPlaylistId: string, limit: number): Promise<VideoRef[]> {
    const channelId = channelIdFrom(uploadsPlaylistId);
    const xml = await this.text(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
      "application/atom+xml",
    );
    const author = decodeXml(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>/.exec(xml)?.[1] ?? "");

    const videos: VideoRef[] = [];
    for (const match of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
      const entry = match[1];
      const videoId = /<yt:videoId>(.*?)<\/yt:videoId>/.exec(entry)?.[1];
      if (!videoId) continue;
      videos.push({
        videoId,
        title: decodeXml(/<title>([\s\S]*?)<\/title>/.exec(entry)?.[1] ?? "Sem título"),
        channelTitle: author,
        publishedAt: /<published>(.*?)<\/published>/.exec(entry)?.[1] ?? "",
        thumbnailUrl:
          /<media:thumbnail url="([^"]+)"/.exec(entry)?.[1] ??
          `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
      });
    }

    return videos
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .slice(0, Math.max(1, limit));
  }

  async getVideos(videoIds: string[]): Promise<VideoRef[]> {
    const results = await Promise.all(
      videoIds.map(async (videoId): Promise<VideoRef | null> => {
        try {
          const raw = await this.text(
            `https://www.youtube.com/oembed?url=${encodeURIComponent(
              `https://www.youtube.com/watch?v=${videoId}`,
            )}&format=json`,
            "application/json",
          );
          const data = JSON.parse(raw) as {
            title?: string;
            author_name?: string;
            thumbnail_url?: string;
          };
          return {
            videoId,
            title: data.title ?? videoId,
            channelTitle: data.author_name ?? "",
            // oEmbed does not expose an upload date; fixed videos do not need one.
            publishedAt: "",
            thumbnailUrl: data.thumbnail_url ?? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
          };
        } catch {
          return null;
        }
      }),
    );
    return results.filter((v): v is VideoRef => v !== null);
  }

  async resolveChannel(query: string): Promise<ChannelRef | null> {
    const raw = query.trim();
    const direct = /^UC[\w-]{22}$/.test(raw)
      ? raw
      : /youtube\.com\/channel\/(UC[\w-]{22})/i.exec(raw)?.[1];
    if (direct) return this.channelFromPage(`https://www.youtube.com/channel/${direct}`);

    const handle =
      /youtube\.com\/(@[\w.-]+)/i.exec(raw)?.[1] ??
      (raw.startsWith("@") ? raw : `@${raw.replace(/\s+/g, "")}`);

    const byHandle = await this.channelFromPage(
      `https://www.youtube.com/${encodeURIComponent(handle)}`,
    ).catch(() => null);
    if (byHandle) return byHandle;

    const html = await this.text(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(raw)}&sp=EgIQAg%253D%253D`,
      "text/html",
    ).catch(() => "");
    const found = /"channelId":"(UC[\w-]{22})"/.exec(html)?.[1];
    return found ? this.channelFromPage(`https://www.youtube.com/channel/${found}`) : null;
  }

  private async channelFromPage(url: string): Promise<ChannelRef | null> {
    const html = await this.text(url, "text/html");
    const channelId = /"externalId":"(UC[\w-]{22})"/.exec(html)?.[1];
    if (!channelId) return null;
    return {
      channelId,
      title: decodeUnicode(
        /"channelMetadataRenderer":\{"title":"([^"]+)"/.exec(html)?.[1] ?? channelId,
      ),
      handle: /"vanityChannelUrl":"[^"]*?\/(@[\w.-]+)"/.exec(html)?.[1],
      uploadsPlaylistId: uploadsIdFrom(channelId),
      thumbnailUrl: /"avatar":\{"thumbnails":\[\{"url":"([^"]+)"/.exec(html)?.[1]?.replace(/\\u0026/g, "&"),
    };
  }
}

export function uploadsIdFrom(channelId: string): string {
  return channelId.startsWith("UC") ? `UU${channelId.slice(2)}` : channelId;
}

export function channelIdFrom(uploadsPlaylistId: string): string {
  return uploadsPlaylistId.startsWith("UU") ? `UC${uploadsPlaylistId.slice(2)}` : uploadsPlaylistId;
}

function decodeUnicode(value: string): string {
  return value.replace(/\\u([\dA-Fa-f]{4})/g, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, "&")
    .trim();
}
