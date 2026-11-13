"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Loader2, MonitorPlay, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { resolveChannel, resolveVideo } from "@/lib/client";
import type { RoutineConfig, RoutineItem } from "@/lib/types";
import { withAlwaysLastAtEnd } from "@/lib/validate";

type Props = {
  routine: RoutineConfig;
  timezones: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (patch: Partial<RoutineConfig>) => Promise<void>;
};

const LOCALES = [
  { value: "pt-BR", label: "Português (Brasil)" },
  { value: "pt-PT", label: "Português (Portugal)" },
  { value: "es-ES", label: "Español" },
  { value: "en-US", label: "English" },
  { value: "it-IT", label: "Italiano" },
  { value: "pl-PL", label: "Polski" },
];

function newId() {
  return `item_${Math.random().toString(36).slice(2, 9)}`;
}

type ItemScheduleMode = "always" | "weekdays" | "weekends";

function itemScheduleMode(item: RoutineItem): ItemScheduleMode {
  if (item.weekendsOnly) return "weekends";
  if (item.weekdaysOnly) return "weekdays";
  return "always";
}

function schedulePatch(mode: ItemScheduleMode): Pick<RoutineItem, "weekdaysOnly" | "weekendsOnly"> {
  if (mode === "weekdays") return { weekdaysOnly: true, weekendsOnly: undefined };
  if (mode === "weekends") return { weekdaysOnly: undefined, weekendsOnly: true };
  return { weekdaysOnly: undefined, weekendsOnly: undefined };
}

function extractVideoId(value: string): string {
  const trimmed = value.trim();
  return /(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{6,})/.exec(trimmed)?.[1] ?? trimmed;
}

export function RoutineEditor({ routine, timezones, open, onOpenChange, onSave }: Props) {
  const [draft, setDraft] = useState<RoutineConfig>(routine);
  const [saving, setSaving] = useState(false);
  const [videoQuery, setVideoQuery] = useState("");
  const [channelQuery, setChannelQuery] = useState("");
  const [adding, setAdding] = useState<"video" | "channel" | null>(null);

  const update = (patch: Partial<RoutineConfig>) => setDraft((d) => ({ ...d, ...patch }));

  const updateItem = (id: string, patch: Partial<RoutineItem>) =>
    setDraft((d) => ({
      ...d,
      items: d.items.map((item) => (item.id === id ? ({ ...item, ...patch } as RoutineItem) : item)),
    }));

  const moveItem = (index: number, delta: number) =>
    setDraft((d) => {
      const items = [...d.items];
      const target = index + delta;
      if (target < 0 || target >= items.length) return d;
      const moving = items[index];
      const neighbor = items[target];
      // The closing pin stays after every other slot, including ones added later.
      if (moving?.alwaysLast && delta < 0) return d;
      if (neighbor?.alwaysLast && !moving?.alwaysLast && delta > 0) return d;
      [items[index], items[target]] = [items[target], items[index]];
      return { ...d, items: withAlwaysLastAtEnd(items) };
    });

  const removeItem = (id: string) =>
    setDraft((d) => ({ ...d, items: d.items.filter((item) => item.id !== id) }));

  /** Fills in the title of a pinned video once its link has been pasted. */
  const lookupFixed = async (id: string) => {
    const item = draft.items.find((i) => i.id === id);
    if (!item || item.kind !== "fixed" || !item.videoId || item.cached?.videoId === item.videoId) {
      return;
    }
    try {
      const video = await resolveVideo(item.videoId);
      setDraft((d) => ({
        ...d,
        items: d.items.map((i) =>
          i.id === id && i.kind === "fixed"
            ? { ...i, cached: video, label: i.label.startsWith("Vídeo fixo") ? video.title.slice(0, 60) : i.label }
            : i,
        ),
      }));
    } catch {
      toast.error("Could not load that video — check the link.");
    }
  };

  const addFixed = async () => {
    if (!videoQuery.trim()) return;
    setAdding("video");
    try {
      const video = await resolveVideo(videoQuery);
      setDraft((d) => ({
        ...d,
        items: withAlwaysLastAtEnd([
          ...d.items,
          { id: newId(), kind: "fixed", label: video.title.slice(0, 60), videoId: video.videoId, cached: video },
        ]),
      }));
      setVideoQuery("");
      toast.success(`Added "${video.title}"`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not find that video");
    } finally {
      setAdding(null);
    }
  };

  const addChannel = async () => {
    if (!channelQuery.trim()) return;
    setAdding("channel");
    try {
      const channel = await resolveChannel(channelQuery);
      setDraft((d) => ({
        ...d,
        items: withAlwaysLastAtEnd([
          ...d.items,
          {
            id: newId(),
            kind: "latest",
            label: `Latest from ${channel.title}`,
            channel,
            maxVideos: 1,
            maxAgeHours: 24,
            required: true,
          },
        ]),
      }));
      setChannelQuery("");
      toast.success(`Watching ${channel.title}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not find that channel");
    } finally {
      setAdding(null);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await onSave({
        name: draft.name,
        runAt: draft.runAt,
        timezone: draft.timezone,
        locale: draft.locale,
        privacy: draft.privacy,
        playlistMode: draft.playlistMode,
        playlistId: draft.playlistId,
        titleTemplate: draft.titleTemplate,
        descriptionTemplate: draft.descriptionTemplate,
        retryUntil: draft.retryUntil,
        retryWindowHours: draft.retryWindowHours,
        weekdaysOnly: draft.weekdaysOnly ? true : false,
        items: draft.items,
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>Edit {routine.name}</DialogTitle>
          <DialogDescription>
            Choose what goes into the playlist, in order, and when the agent should build it.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="videos" className="gap-0">
          <div className="px-6 pt-4">
            <TabsList className="w-full">
              <TabsTrigger value="videos" className="flex-1">
                Videos
              </TabsTrigger>
              <TabsTrigger value="schedule" className="flex-1">
                Schedule
              </TabsTrigger>
              <TabsTrigger value="playlist" className="flex-1">
                Playlist
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="max-h-[55vh] overflow-y-auto px-6 py-5">
            <TabsContent value="videos" className="mt-0 space-y-4">
              {draft.items.length === 0 && (
                <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  This routine has no videos yet. Add a channel to follow, or pin a video below.
                </p>
              )}

              {draft.items.map((item, index) => (
                <div key={item.id} className="rounded-xl border bg-card p-4">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={item.kind === "latest" ? "default" : "secondary"}>
                          {item.kind === "latest" ? "Daily" : "Fixed"}
                        </Badge>
                        {itemScheduleMode(item) !== "always" && (
                          <Badge variant="outline" className="font-normal">
                            {itemScheduleMode(item) === "weekdays" ? "Mon–Fri" : "Sat–Sun"}
                          </Badge>
                        )}
                        {item.activeFrom && (
                          <Badge variant="outline" className="font-normal">
                            starts {item.activeFrom}
                          </Badge>
                        )}
                        {item.activeUntil && (
                          <Badge variant="outline" className="font-normal">
                            ends {item.activeUntil}
                          </Badge>
                        )}
                        {item.alwaysLast && (
                          <Badge variant="outline" className="font-normal">
                            Always last
                          </Badge>
                        )}
                        <Input
                          value={item.label}
                          onChange={(e) => updateItem(item.id, { label: e.target.value })}
                          className="h-8 border-0 bg-transparent px-1 text-sm font-medium shadow-none focus-visible:bg-muted"
                        />
                      </div>
                      <p className="mt-1 truncate pl-1 text-xs text-muted-foreground">
                        {item.kind === "latest"
                          ? `${item.channel.title}${item.channel.handle ? ` · ${item.channel.handle}` : ""}`
                          : (item.cached?.title ?? "No video chosen yet")}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        disabled={index === 0 || Boolean(item.alwaysLast)}
                        onClick={() => moveItem(index, -1)}
                        aria-label="Move up"
                      >
                        <ArrowUp className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        disabled={
                          index === draft.items.length - 1 ||
                          Boolean(draft.items[index + 1]?.alwaysLast && !item.alwaysLast)
                        }
                        onClick={() => moveItem(index, 1)}
                        aria-label="Move down"
                      >
                        <ArrowDown className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-muted-foreground hover:text-destructive"
                        onClick={() => removeItem(item.id)}
                        aria-label="Remove"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>

                  {item.kind === "fixed" && (
                    <div className="mt-3 space-y-3 border-t pt-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Video link or ID</Label>
                        <Input
                          value={item.videoId}
                          placeholder="https://www.youtube.com/watch?v=…"
                          onChange={(e) =>
                            updateItem(item.id, {
                              videoId: extractVideoId(e.target.value),
                              cached: undefined,
                            })
                          }
                          onBlur={() => void lookupFixed(item.id)}
                          className="h-9"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Runs on</Label>
                        <Select
                          value={itemScheduleMode(item)}
                          onValueChange={(value) =>
                            updateItem(item.id, schedulePatch(value as ItemScheduleMode))
                          }
                        >
                          <SelectTrigger className="h-9 w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="always">Every day</SelectItem>
                            <SelectItem value="weekdays">Weekdays only (Mon–Fri)</SelectItem>
                            <SelectItem value="weekends">Weekends only (Sat–Sun)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Starts on (optional)</Label>
                        <Input
                          type="date"
                          value={item.activeFrom ?? ""}
                          onChange={(e) =>
                            updateItem(item.id, {
                              activeFrom: e.target.value || undefined,
                            })
                          }
                          className="h-9"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Finished date (optional)</Label>
                        <Input
                          type="date"
                          value={item.activeUntil ?? ""}
                          onChange={(e) =>
                            updateItem(item.id, {
                              activeUntil: e.target.value || undefined,
                            })
                          }
                          className="h-9"
                        />
                      </div>
                    </div>
                  )}

                  {item.kind === "latest" && (
                    <div className="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">How many videos</Label>
                        <Input
                          type="number"
                          min={1}
                          max={10}
                          value={item.maxVideos}
                          onChange={(e) => updateItem(item.id, { maxVideos: Number(e.target.value) })}
                          className="h-9"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Uploaded within (h)</Label>
                        <Input
                          type="number"
                          min={1}
                          max={8760}
                          value={item.maxAgeHours}
                          onChange={(e) => updateItem(item.id, { maxAgeHours: Number(e.target.value) })}
                          className="h-9"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Title must contain</Label>
                        <Input
                          value={item.titleFilter ?? ""}
                          placeholder="optional"
                          onChange={(e) => updateItem(item.id, { titleFilter: e.target.value })}
                          className="h-9"
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-3">
                        <Label className="text-xs">If several match, use</Label>
                        <Select
                          value={item.matchPreference ?? "newest"}
                          onValueChange={(value) =>
                            updateItem(item.id, {
                              matchPreference: value === "oldest" ? "oldest" : "newest",
                            })
                          }
                        >
                          <SelectTrigger className="h-9 w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="newest">Most recent</SelectItem>
                            <SelectItem value="oldest">Oldest</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <label className="flex items-center gap-2 sm:col-span-3">
                        <Switch
                          checked={item.required}
                          onCheckedChange={(required) => updateItem(item.id, { required })}
                        />
                        <span className="text-xs text-muted-foreground">
                          Required — wait and retry instead of publishing without today&apos;s video
                        </span>
                      </label>
                      <div className="space-y-1.5 sm:col-span-3">
                        <Label className="text-xs">Runs on</Label>
                        <Select
                          value={itemScheduleMode(item)}
                          onValueChange={(value) =>
                            updateItem(item.id, schedulePatch(value as ItemScheduleMode))
                          }
                        >
                          <SelectTrigger className="h-9 w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="always">Every day</SelectItem>
                            <SelectItem value="weekdays">Weekdays only (Mon–Fri)</SelectItem>
                            <SelectItem value="weekends">Weekends only (Sat–Sun)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5 sm:col-span-3 grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label className="text-xs">Starts on (optional)</Label>
                          <Input
                            type="date"
                            value={item.activeFrom ?? ""}
                            onChange={(e) =>
                              updateItem(item.id, {
                                activeFrom: e.target.value || undefined,
                              })
                            }
                            className="h-9"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Finished date (optional)</Label>
                          <Input
                            type="date"
                            value={item.activeUntil ?? ""}
                            onChange={(e) =>
                              updateItem(item.id, {
                                activeUntil: e.target.value || undefined,
                              })
                            }
                            className="h-9"
                          />
                          <p className="text-[11px] text-muted-foreground">
                            After this day the slot is skipped — use for seasonal novenas.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              <div className="grid gap-3 rounded-xl border border-dashed p-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-xs">Follow a channel&apos;s daily uploads</Label>
                  <div className="flex gap-2">
                    <Input
                      value={channelQuery}
                      onChange={(e) => setChannelQuery(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && addChannel()}
                      placeholder="@handle or channel link"
                      className="h-9"
                    />
                    <Button
                      size="icon"
                      variant="secondary"
                      className="size-9 shrink-0"
                      onClick={addChannel}
                      disabled={adding !== null}
                      aria-label="Add channel"
                    >
                      {adding === "channel" ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <MonitorPlay className="size-4" />
                      )}
                    </Button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs">Pin a video that never changes</Label>
                  <div className="flex gap-2">
                    <Input
                      value={videoQuery}
                      onChange={(e) => setVideoQuery(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && addFixed()}
                      placeholder="video link or ID"
                      className="h-9"
                    />
                    <Button
                      size="icon"
                      variant="secondary"
                      className="size-9 shrink-0"
                      onClick={addFixed}
                      disabled={adding !== null}
                      aria-label="Add video"
                    >
                      {adding === "video" ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Plus className="size-4" />
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="schedule" className="mt-0 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="routine-name">Routine name</Label>
                  <Input
                    id="routine-name"
                    value={draft.name}
                    onChange={(e) => update({ name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="routine-time">Build at</Label>
                  <Input
                    id="routine-time"
                    type="time"
                    value={draft.runAt}
                    onChange={(e) => update({ runAt: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Time zone</Label>
                <Select value={draft.timezone} onValueChange={(timezone) => update({ timezone })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[...new Set([draft.timezone, ...timezones])].map((tz) => (
                      <SelectItem key={tz} value={tz}>
                        {tz.replace(/_/g, " ")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Language for dates in the playlist</Label>
                <Select value={draft.locale} onValueChange={(locale) => update({ locale })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LOCALES.map((l) => (
                      <SelectItem key={l.value} value={l.value}>
                        {l.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="retry-until">Keep retrying until</Label>
                <Input
                  id="retry-until"
                  type="time"
                  value={draft.retryUntil ?? ""}
                  onChange={(e) => update({ retryUntil: e.target.value || undefined })}
                />
                <p className="text-xs text-muted-foreground">
                  If today&apos;s video is not up yet at build time, the agent checks again every 10
                  minutes until this time (your local routine timezone).
                </p>
              </div>

              <label className="flex items-start gap-3 rounded-lg border p-4">
                <Switch
                  checked={Boolean(draft.weekdaysOnly)}
                  onCheckedChange={(weekdaysOnly) =>
                    update({ weekdaysOnly: weekdaysOnly ? true : undefined })
                  }
                />
                <div className="space-y-1">
                  <span className="text-sm font-medium">Weekdays only (Mon–Fri)</span>
                  <p className="text-xs text-muted-foreground">
                    Skip this entire routine on weekends — nothing is built and no notification is
                    sent. Use this for afternoon playlists that move to the morning on Sat–Sun.
                  </p>
                </div>
              </label>
            </TabsContent>

            <TabsContent value="playlist" className="mt-0 space-y-5">
              <div className="space-y-2">
                <Label>Playlist strategy</Label>
                <Select
                  value={draft.playlistMode}
                  onValueChange={(v) => update({ playlistMode: v as RoutineConfig["playlistMode"] })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rolling">Reuse one playlist and refresh it daily</SelectItem>
                    <SelectItem value="daily">Create a new playlist every day</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="playlist-id">Existing playlist ID</Label>
                <Input
                  id="playlist-id"
                  value={draft.playlistId ?? ""}
                  placeholder="Leave empty and the agent creates one"
                  onChange={(e) => update({ playlistId: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label>Visibility</Label>
                <Select
                  value={draft.privacy}
                  onValueChange={(v) => update({ privacy: v as RoutineConfig["privacy"] })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="private">Private</SelectItem>
                    <SelectItem value="unlisted">Unlisted</SelectItem>
                    <SelectItem value="public">Public</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="title-template">Playlist title</Label>
                <Input
                  id="title-template"
                  value={draft.titleTemplate}
                  onChange={(e) => update({ titleTemplate: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description-template">Playlist description</Label>
                <Textarea
                  id="description-template"
                  rows={5}
                  value={draft.descriptionTemplate}
                  onChange={(e) => update({ descriptionTemplate: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  Placeholders: <code>{"{date}"}</code>, <code>{"{date_short}"}</code>,{" "}
                  <code>{"{weekday}"}</code>, <code>{"{count}"}</code>, <code>{"{duration}"}</code>,{" "}
                  <code>{"{tracklist}"}</code>, <code>{"{timestamp}"}</code>
                </p>
              </div>
            </TabsContent>
          </div>
        </Tabs>

        <DialogFooter className="border-t px-6 py-4">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
