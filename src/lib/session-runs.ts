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

/** Merge browser-persisted runs with server runs; session entries fill gaps on serverless. */
export function mergeRuns(sessionRuns: Run[], serverRuns: Run[]): Run[] {
  const byId = new Map<string, Run>();
  for (const run of serverRuns) byId.set(run.id, run);
  for (const run of sessionRuns) {
    if (!byId.has(run.id)) byId.set(run.id, run);
  }
  return [...byId.values()]
    .sort((a, b) => new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime())
    .slice(0, MAX_RUNS);
}
