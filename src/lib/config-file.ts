import { readFileSync } from "node:fs";
import path from "node:path";
import { defaultConfig } from "@/lib/defaults";
import type { AppConfig, RoutineConfig } from "@/lib/types";
import { applyRoutinePatch } from "@/lib/validate";

/** Static default path so the production bundler can trace a single file. */
const DEFAULT_CONFIG_FILE = path.join(process.cwd(), "vigil.config.json");

export const CONFIG_FILE = process.env.VIGIL_CONFIG_FILE?.trim() || DEFAULT_CONFIG_FILE;

/**
 * A committed config file is what lets a scheduled CI job build the same
 * playlists as the dashboard: there is no database to share, so the settings
 * travel with the repository.
 */
export function loadConfigFile(): AppConfig | null {
  let raw: string;
  try {
    const custom = process.env.VIGIL_CONFIG_FILE?.trim();
    raw = custom
      ? readFileSync(/* turbopackIgnore: true */ custom, "utf8")
      : readFileSync(DEFAULT_CONFIG_FILE, "utf8");
  } catch {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as { routines?: unknown };
    if (!Array.isArray(parsed.routines) || !parsed.routines.length) return null;

    const base = new Map(defaultConfig().routines.map((r) => [r.id, r]));
    const routines: RoutineConfig[] = [];
    for (const entry of parsed.routines) {
      const id = (entry as { id?: unknown }).id;
      if (typeof id !== "string") continue;
      const template = base.get(id) ?? { ...base.values().next().value!, id, items: [] };
      routines.push(applyRoutinePatch({ ...template, id }, entry));
    }
    return routines.length ? { routines } : null;
  } catch (error) {
    throw new Error(
      `${CONFIG_FILE} is not valid JSON: ${error instanceof Error ? error.message : error}`,
    );
  }
}

/** Overlay committed settings on top of locally stored runtime state. */
export function mergeConfigWithStore(stored: AppConfig, fromFile: AppConfig): AppConfig {
  const byId = new Map(stored.routines.map((routine) => [routine.id, routine]));
  return {
    routines: fromFile.routines.map((fileRoutine) => {
      const saved = byId.get(fileRoutine.id);
      if (!saved) return fileRoutine;

      const items = fileRoutine.items.map((item) => {
        const prev = saved.items.find((i) => i.id === item.id);
        if (item.kind === "fixed" && prev?.kind === "fixed" && prev.cached?.videoId === item.videoId) {
          return { ...item, cached: prev.cached };
        }
        return item;
      });

      return {
        ...fileRoutine,
        enabled: saved.enabled,
        playlistId: saved.playlistId?.startsWith("PL") ? saved.playlistId : fileRoutine.playlistId,
        items,
        lastRunAt: saved.lastRunAt,
        lastRunStatus: saved.lastRunStatus,
        lastSuccessAt: saved.lastSuccessAt,
      };
    }),
  };
}

/** The routines as they should be written back out for committing. */
export function exportableConfig(config: AppConfig) {
  return {
    routines: config.routines.map((routine) => ({
      id: routine.id,
      name: routine.name,
      emoji: routine.emoji,
      enabled: routine.enabled,
      weekdaysOnly: routine.weekdaysOnly,
      runAt: routine.runAt,
      timezone: routine.timezone,
      locale: routine.locale,
      playlistMode: routine.playlistMode,
      // Locally simulated ids mean nothing to anyone else, so never export them.
      playlistId: routine.playlistId?.startsWith("PL") ? routine.playlistId : "",
      titleTemplate: routine.titleTemplate,
      descriptionTemplate: routine.descriptionTemplate,
      privacy: routine.privacy,
      retryUntil: routine.retryUntil,
      retryWindowHours: routine.retryWindowHours,
      items: routine.items,
    })),
  };
}
