"use client";

import { useState } from "react";
import { Download, Loader2, Rss, RotateCcw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { resetSimulation } from "@/lib/client";
import type { AppState } from "@/lib/client";
import { withBasePath } from "@/lib/base-path";

export function ConnectionPanel({
  state,
  onChanged,
}: {
  state: AppState;
  onChanged: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false);
  const live = state.writeTarget === "youtube";

  const reset = async () => {
    setBusy(true);
    try {
      await resetSimulation();
      toast.success("Simulated playlists cleared");
      await onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not reset");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b px-5 py-4">
        <CardTitle className="flex items-center gap-2 text-base">
          {live ? (
            <ShieldCheck className="size-4 text-muted-foreground" />
          ) : (
            <Rss className="size-4 text-muted-foreground" />
          )}
          YouTube connection
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 px-5 py-4 text-sm text-muted-foreground">
        <div className="space-y-1.5">
          <p className="font-medium text-foreground">Reading</p>
          <p>
            {state.readSource === "api"
              ? "Through the YouTube Data API with your key."
              : "Through YouTube's public channel feeds — real uploads, no API key and no quota to worry about."}
          </p>
        </div>

        <div className="space-y-1.5">
          <p className="font-medium text-foreground">Writing</p>
          {live ? (
            <p>
              Connected to your account. The agent creates and reorders real playlists on YouTube.
            </p>
          ) : (
            <p>
              Playlists are being built locally so you can check the result before anything touches
              your account. Add <code className="text-foreground">YOUTUBE_CLIENT_ID</code>,{" "}
              <code className="text-foreground">YOUTUBE_CLIENT_SECRET</code> and{" "}
              <code className="text-foreground">YOUTUBE_REFRESH_TOKEN</code> — run{" "}
              <code className="text-foreground">npm run youtube:auth</code> to get the last one — and
              restart to publish for real.
            </p>
          )}
        </div>

        {state.ephemeral && (
          <p>
            Settings are being kept in memory only: this host has no writable{" "}
            <code className="text-foreground">data/</code> directory, so they reset on restart.
          </p>
        )}

        <div className="space-y-1.5 border-t pt-4">
          <p className="font-medium text-foreground">Running it on a schedule</p>
          <p>
            To have a scheduled job build these playlists, commit your settings as{" "}
            <code className="text-foreground">vigil.config.json</code> so the job reads the same
            routines you see here.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="secondary" size="sm" asChild>
              <a href={withBasePath("/api/config")} download="vigil.config.json">
                <Download className="size-4" />
                Download vigil.config.json
              </a>
            </Button>
            {!live && (
              <Button variant="ghost" size="sm" onClick={reset} disabled={busy}>
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RotateCcw className="size-4" />
                )}
                Clear simulated playlists
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
