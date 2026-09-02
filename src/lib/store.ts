import { promises as fs } from "node:fs";
import path from "node:path";
import { loadConfigFile, mergeConfigWithStore } from "@/lib/config-file";
import { defaultConfig } from "@/lib/defaults";
import type { AppConfig, Run, StoreShape } from "@/lib/types";

const DATA_DIR = process.env.PRAYER_DATA_DIR || path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "store.json");
const MAX_RUNS = 60;

function baseConfig(): AppConfig {
  return loadConfigFile() ?? defaultConfig();
}

function emptyStore(): StoreShape {
  return {
    config: baseConfig(),
    runs: [],
    createdPlaylists: {},
    simulated: { playlists: {} },
  };
}

type Cache = { data: StoreShape; ephemeral: boolean; loadedAt: number };

// Next.js reloads modules between requests in dev, so hang the cache off
// globalThis to keep a single source of truth per process.
const globalRef = globalThis as typeof globalThis & { __prayerStore?: Cache };

let writeChain: Promise<unknown> = Promise.resolve();

async function loadFromDisk(): Promise<Cache> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoreShape>;
    const fileConfig = baseConfig();
    const storedRoutines = parsed.config?.routines ?? [];
    const config =
      storedRoutines.length > 0
        ? mergeConfigWithStore({ routines: storedRoutines }, fileConfig)
        : fileConfig;
    return {
      ephemeral: false,
      loadedAt: Date.now(),
      data: {
        // Committed settings from vigil.config.json win; the store keeps runtime
        // state such as playlist ids, run history, and fixed-video cache.
        config,
        runs: parsed.runs ?? [],
        createdPlaylists: parsed.createdPlaylists ?? {},
        simulated: { playlists: parsed.simulated?.playlists ?? {} },
      },
    };
  } catch {
    return { ephemeral: false, loadedAt: Date.now(), data: emptyStore() };
  }
}

export async function getStore(): Promise<StoreShape> {
  if (!globalRef.__prayerStore) {
    globalRef.__prayerStore = await loadFromDisk();
  } else if (!globalRef.__prayerStore.ephemeral) {
    try {
      const stat = await fs.stat(DATA_FILE);
      if (stat.mtimeMs > globalRef.__prayerStore.loadedAt) {
        globalRef.__prayerStore = await loadFromDisk();
      }
    } catch {
      // store file missing — keep in-memory copy
    }
  }
  return globalRef.__prayerStore.data;
}

async function persist(cache: Cache) {
  if (cache.ephemeral) return;
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${DATA_FILE}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(cache.data, null, 2), "utf8");
    await fs.rename(tmp, DATA_FILE);
  } catch {
    // Read-only filesystems (serverless) still get a working in-memory store.
    cache.ephemeral = true;
  }
}

/** Serialised read-modify-write against the JSON store. */
export async function mutateStore<T>(fn: (store: StoreShape) => T | Promise<T>): Promise<T> {
  const run = writeChain.then(async () => {
    await getStore();
    const cache = globalRef.__prayerStore!;
    const result = await fn(cache.data);
    await persist(cache);
    return result;
  });
  writeChain = run.catch(() => undefined);
  return run;
}

export async function isEphemeral(): Promise<boolean> {
  // Serverless hosts cannot persist data/store.json between requests.
  if (process.env.VERCEL === "1") return true;
  await getStore();
  return globalRef.__prayerStore!.ephemeral;
}

export async function recordRun(run: Run): Promise<void> {
  await mutateStore((store) => {
    store.runs.unshift(run);
    store.runs.splice(MAX_RUNS);
    const routine = store.config.routines.find((r) => r.id === run.routineId);
    if (routine && !run.dryRun) {
      routine.lastRunAt = run.finishedAt;
      routine.lastRunStatus = run.status;
    }
  });
}
