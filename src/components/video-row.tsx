import { Badge } from "@/components/ui/badge";
import { withBasePath } from "@/lib/base-path";
import { watchUrl } from "@/lib/links";
import { cn } from "@/lib/utils";
import type { VideoRef } from "@/lib/types";

function timeAgo(iso: string): string | null {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return null;
  const hours = Math.floor((Date.now() - then) / 3_600_000);
  if (hours < 1) return "just uploaded";
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "yesterday" : `${days}d ago`;
}

export function VideoRow({
  video,
  index,
  tag,
  tone = "daily",
}: {
  video: VideoRef;
  index: number;
  tag: string;
  tone?: "daily" | "fixed";
}) {
  return (
    <li className="flex items-start gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted/60">
      <span className="mt-6 w-4 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
        {index + 1}
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={video.thumbnailUrl ?? withBasePath(`/api/thumb?seed=${video.videoId}&title=${encodeURIComponent(video.title)}`)}
        alt=""
        loading="lazy"
        className="h-12 w-[5.3rem] shrink-0 rounded-md object-cover ring-1 ring-black/5"
      />
      <div className="min-w-0 flex-1">
        <a
          href={watchUrl(video.videoId)}
          target="_blank"
          rel="noreferrer"
          className="line-clamp-2 text-sm leading-snug font-medium hover:underline"
        >
          {video.title}
        </a>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {[video.channelTitle, video.durationLabel, timeAgo(video.publishedAt)]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <Badge
        variant="outline"
        className={cn(
          "mt-1 shrink-0 text-[0.68rem] font-medium",
          tone === "daily"
            ? "border-primary/30 bg-primary/10 text-primary dark:text-primary"
            : "border-border bg-muted text-muted-foreground",
        )}
      >
        {tag}
      </Badge>
    </li>
  );
}
