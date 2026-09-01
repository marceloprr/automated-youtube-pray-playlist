import type { Run } from "@/lib/types";

const STORAGE_KEY = "vigil-session-runs";
const MAX_RUNS = 25;

function read(): Run[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Run[]) : [];
  } catch {
    return [];
  }
}

function write(runs: Run[]) {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(runs.slice(0, MAX_RUNS)));
}

/** Keep build results in the browser when the server cannot write `data/store.json`. */
export function loadSessionRuns(): Run[] {
  return read();
}

export function rememberSessionRun(run: Run): Run[] {
  const runs = [run, ...read().filter((entry) => entry.id !== run.id)];
  write(runs);
  return runs;
}

/** Server runs win when both sides logged the same build. */
export function mergeRuns(sessionRuns: Run[], serverRuns: Run[]): Run[] {
  const seen = new Set<string>();
  const merged: Run[] = [];
  for (const run of [...sessionRuns, ...serverRuns]) {
    if (seen.has(run.id)) continue;
    seen.add(run.id);
    merged.push(run);
  }
  return merged.slice(0, MAX_RUNS);
}
