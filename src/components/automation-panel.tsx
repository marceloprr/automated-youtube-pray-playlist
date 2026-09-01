"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  RefreshCw,
  Timer,
  Workflow,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchAutomation, type AutomationInfo } from "@/lib/client";
import { formatRelative } from "@/lib/time";
import { cn } from "@/lib/utils";

function runStatus(run: AutomationInfo["runs"][number]) {
  if (run.status === "completed") {
    if (run.conclusion === "success") {
      return {
        label: "Success",
        Icon: CheckCircle2,
        className: "text-emerald-600 dark:text-emerald-400",
      };
    }
    if (run.conclusion === "cancelled") {
      return {
        label: "Cancelled",
        Icon: XCircle,
        className: "text-muted-foreground",
      };
    }
    return {
      label: run.conclusion ?? "Failed",
      Icon: XCircle,
      className: "text-destructive",
    };
  }
  if (run.status === "in_progress" || run.status === "queued") {
    return {
      label: run.status === "queued" ? "Queued" : "Running",
      Icon: Loader2,
      className: cn("text-primary", run.status === "in_progress" && "animate-spin"),
    };
  }
  return {
    label: run.status,
    Icon: AlertTriangle,
    className: "text-amber-600 dark:text-amber-400",
  };
}

export function AutomationPanel() {
  const [info, setInfo] = useState<AutomationInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setInfo(await fetchAutomation());
    } catch {
      setInfo(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 60_000);
    return () => clearInterval(id);
  }, [load]);

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Workflow className="size-4 text-muted-foreground" />
            Scheduled builds
          </CardTitle>
          <Button variant="ghost" size="icon-sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={cn("size-4", loading && "animate-spin")} />
            <span className="sr-only">Refresh</span>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 px-5 py-4 text-sm">
        <div className="flex flex-wrap gap-2">
          {info?.githubActionsUrl ? (
            <Button variant="secondary" size="sm" asChild>
              <a href={info.githubActionsUrl} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" />
                GitHub Actions
              </a>
            </Button>
          ) : (
            <Button variant="secondary" size="sm" disabled>
              <ExternalLink className="size-4" />
              GitHub Actions
            </Button>
          )}
          <Button variant="secondary" size="sm" asChild>
            <a href={info?.cronJobUrl ?? "https://console.cron-job.org/jobs"} target="_blank" rel="noreferrer">
              <Timer className="size-4" />
              cron-job.org
            </a>
          </Button>
        </div>

        <p className="text-muted-foreground">
          Automatic builds run on GitHub Actions, triggered by cron-job.org every 15 minutes during
          each routine&apos;s window. This machine only builds when you click{" "}
          <span className="text-foreground">Build now</span>.
        </p>

        {loading && !info ? (
          <div className="flex items-center gap-2 py-4 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Loading recent runs…
          </div>
        ) : info?.runsError ? (
          <p className="rounded-lg border border-dashed px-3 py-2 text-muted-foreground">{info.runsError}</p>
        ) : info?.runs.length === 0 ? (
          <p className="rounded-lg border border-dashed px-3 py-2 text-center text-muted-foreground">
            No GitHub Actions runs yet.
          </p>
        ) : (
          <ol className="divide-y rounded-lg border">
            {info?.runs.map((run) => {
              const { Icon, className, label } = runStatus(run);
              return (
                <li key={run.id} className="flex gap-3 px-3 py-2.5">
                  <Icon className={cn("mt-0.5 size-4 shrink-0", className)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-medium">Run #{run.number}</span>
                      <span className="text-xs text-muted-foreground">
                        {run.createdAt ? formatRelative(run.createdAt) : ""}
                      </span>
                      <Badge variant="secondary" className="h-5 px-1.5 text-[0.65rem] font-normal">
                        {run.event.replace("_", " ")}
                      </Badge>
                      <Badge variant="outline" className="h-5 px-1.5 text-[0.65rem] font-normal">
                        {label}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-muted-foreground">{run.title}</p>
                  </div>
                  {run.htmlUrl && (
                    <a
                      href={run.htmlUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 shrink-0 text-muted-foreground hover:text-foreground"
                      aria-label="Open run on GitHub"
                    >
                      <ExternalLink className="size-4" />
                    </a>
                  )}
                </li>
              );
            })}
          </ol>
        )}

        {info?.githubRepo && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="size-3.5 shrink-0" />
            Monitoring {info.githubRepo} · refreshes every minute
          </p>
        )}
      </CardContent>
    </Card>
  );
}
