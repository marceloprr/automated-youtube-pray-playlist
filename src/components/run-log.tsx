"use client";

import { AlertTriangle, CheckCircle2, ExternalLink, History, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRelative } from "@/lib/time";
import { cn } from "@/lib/utils";
import { formatOpDetail } from "@/lib/op-details";
import type { PlaylistOp, Run } from "@/lib/types";

function summarize(ops: PlaylistOp[], simulated = false): string {
  const counts = ops.reduce<Record<string, number>>((acc, op) => {
    acc[op.action] = (acc[op.action] ?? 0) + 1;
    return acc;
  }, {});
  const parts: string[] = [];
  if (counts["create-playlist"]) {
    parts.push(simulated ? "would create playlist" : "created the playlist");
  }
  if (counts.add) parts.push(simulated ? `${counts.add} would be added` : `${counts.add} added`);
  if (counts.remove) parts.push(simulated ? `${counts.remove} would be removed` : `${counts.remove} removed`);
  if (counts.move) parts.push(simulated ? `${counts.move} would be reordered` : `${counts.move} reordered`);
  if (!parts.length) return counts.keep ? "already up to date" : "no changes";
  return parts.join(", ");
}

const ICONS = {
  success: { Icon: CheckCircle2, className: "text-emerald-600 dark:text-emerald-400" },
  partial: { Icon: AlertTriangle, className: "text-amber-600 dark:text-amber-400" },
  failed: { Icon: XCircle, className: "text-destructive" },
};

export function RunLog({ runs }: { runs: Run[] }) {
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b px-5 py-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="size-4 text-muted-foreground" />
          Activity
        </CardTitle>
      </CardHeader>
      <CardContent className="px-5 py-2">
        {runs.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Nothing yet. Preview or build a playlist from a routine card — results stay in this
            browser tab. Scheduled GitHub Actions builds appear in the Automation panel.
          </p>
        ) : (
          <ol className="divide-y">
            {runs.map((run) => {
              const { Icon, className } = ICONS[run.status];
              return (
                <li key={run.id} className="flex gap-3 py-3">
                  <Icon className={cn("mt-0.5 size-4 shrink-0", className)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-sm font-medium">{run.routineName}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatRelative(run.finishedAt)}
                      </span>
                      <Badge variant="secondary" className="h-5 px-1.5 text-[0.65rem] font-normal">
                        {run.dryRun ? "preview" : run.trigger}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {run.error ??
                        `${run.videos.length} videos · ${summarize(run.ops, run.dryRun)}${
                          run.dryRun ? " · simulated" : ""
                        }`}
                    </p>
                    {run.ops
                      .map((op) => formatOpDetail(op))
                      .filter((line): line is string => Boolean(line))
                      .map((line, index) => (
                        <p
                          key={`${run.id}-op-${index}`}
                          className="mt-0.5 font-mono text-xs text-muted-foreground"
                        >
                          {line}
                        </p>
                      ))}
                    {run.warnings.map((warning, index) => (
                      <p key={`${run.id}-warning-${index}`} className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
                        {warning}
                      </p>
                    ))}
                  </div>
                  {run.playlistUrl && (
                    <a
                      href={run.playlistUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 shrink-0 text-muted-foreground hover:text-foreground"
                      aria-label="Open playlist"
                    >
                      <ExternalLink className="size-4" />
                    </a>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {runs.length > 0 && (
          <p className="border-t py-3 text-xs text-muted-foreground">
            Dashboard builds are kept in this browser tab. Scheduled GitHub Actions builds appear
            under Automation.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
