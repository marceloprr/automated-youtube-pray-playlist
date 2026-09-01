export async function register() {
  // Builds are triggered externally (cron-job.org → GitHub Actions, or /api/cron).
  // The in-process scheduler is opt-in via PRAYER_ENABLE_SCHEDULER=1.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.PRAYER_ENABLE_SCHEDULER !== "1") return;
  const { startScheduler } = await import("@/lib/scheduler");
  startScheduler();
}
