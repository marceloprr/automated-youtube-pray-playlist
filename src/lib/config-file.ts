import { readFileSync } from "node:fs";
import path from "node:path";
import { defaultConfig } from "@/lib/defaults";
import type { AppConfig, RoutineConfig } from "@/lib/types";
import { applyRoutinePatch } from "@/lib/validate";

export const CONFIG_FILE =
  process.env.VIGIL_CONFIG_FILE || path.join(process.cwd(), "vigil.config.json");

/**
 * A committed config file is what lets a scheduled CI job build the same
 * playlists as the dashboard: there is no database to share, so the settings
 * travel with the repository.
 */
export function loadConfigFile(): AppConfig | null {
  let raw: string;
  try {
    raw = readFileSync(CONFIG_FILE, "utf8");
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

/** The routines as they should be written back out for committing. */
export function exportableConfig(config: AppConfig) {
  return {
    routines: config.routines.map((routine) => ({
      id: routine.id,
      name: routine.name,
      emoji: routine.emoji,
      enabled: routine.enabled,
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
