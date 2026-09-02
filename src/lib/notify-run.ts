import type { Run } from "@/lib/types";

/** Whether a run is worth emailing (failed or playlist changed). */
export function shouldNotifyRun(run: Run): boolean {
  if (run.status === "failed") return true;
  return Boolean(run.changed);
}
