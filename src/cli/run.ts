/**
 * Headless entry point, so a scheduled job can build the playlists without
 * running the web server.
 *
 *   npm run agent -- --routine morning
 *   npm run agent -- --due
 */
import "./load-env";
import { syncRoutine } from "@/lib/agent";
import { CONFIG_FILE } from "@/lib/config-file";
import { shouldNotifyRun } from "@/lib/notify-run";
import { formatRunReport } from "@/lib/run-report";
import { emailConfigured, sendEmail } from "@/lib/send-email";
import { getStore } from "@/lib/store";
import { runCatchUpRoutines, runDueRoutines } from "@/lib/scheduler";
import type { RoutineSchedule } from "@/lib/scheduler";
import type { Run } from "@/lib/types";
import { hasActiveSlotsToday, runsOnDay } from "@/lib/time";
import { formatOpsDetails } from "@/lib/op-details";
import { credentialStatus } from "@/lib/youtube";

type Options = {
  routineIds: string[];
  due: boolean;
  catchUp: boolean;
  dryRun: boolean;
  allowCreate: boolean;
  notify: boolean;
  jsonOut?: string;
};

function parseArgs(argv: string[]): Options {
  let notify: boolean | undefined;
  const options: Options = {
    routineIds: [],
    due: false,
    catchUp: false,
    dryRun: false,
    allowCreate: false,
    notify: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--routine" || arg === "-r") options.routineIds.push(argv[++i] ?? "");
    else if (arg === "--due") options.due = true;
    else if (arg === "--catch-up") options.catchUp = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--allow-create") options.allowCreate = true;
    else if (arg === "--notify") notify = true;
    else if (arg === "--no-notify") notify = false;
    else if (arg === "--json-out") options.jsonOut = argv[++i] ?? "";
    else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "Usage: npm run agent -- [options]",
          "",
          "  -r, --routine <id>  Build this routine now (repeatable)",
          "      --due           Build only the routines whose time has come",
          "      --catch-up      Build today's routines even if the retry window passed",
          "      --dry-run       Report what would change without writing",
          "      --allow-create  Permit creating a playlist that does not exist yet",
          "      --notify        Send NOTIFY_EMAIL_TO after the run (also auto when env is set)",
          "      --no-notify     Skip email even when NOTIFY_EMAIL_TO is set",
          "      --json-out <f>  Write run results as JSON for CI integrations",
        ].join("\n"),
      );
      process.exit(0);
    }
  }
  if (!options.routineIds.length && !options.due && !options.catchUp) options.due = true;
  options.notify = notify ?? emailConfigured();
  return options;
}

function report(run: Run): void {
  const heading = `${run.routineName}: ${run.status}`;
  console.log(`\n${heading}`);
  console.log("-".repeat(heading.length));
  if (run.playlistUrl) console.log(`playlist  ${run.playlistUrl}`);
  for (const [index, video] of run.videos.entries()) {
    console.log(`  ${index + 1}. ${video.title} (${video.videoId})`);
  }
  const actionChanges = run.ops.filter((op) => op.action !== "keep");
  console.log(
    actionChanges.length
      ? `changes   ${actionChanges.map((o) => o.action).join(", ")}`
      : "changes   none",
  );
  for (const line of formatOpsDetails(run)) console.log(line);
  for (const warning of run.warnings) console.log(`warning   ${warning}`);
  if (run.error) console.log(`error     ${run.error}`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const status = credentialStatus();

  console.log(`config    ${CONFIG_FILE}`);
  console.log(`reading   ${status.readSource === "api" ? "YouTube Data API" : "public channel feeds"}`);
  console.log(`writing   ${status.writeTarget === "youtube" ? "YouTube" : "local simulation"}`);

  const store = await getStore();

  if (!options.allowCreate && status.writeTarget === "youtube") {
    // Without durable storage a created playlist id is forgotten immediately,
    // so a scheduled job would make a brand new playlist on every single run.
    const missing = store.config.routines
      .filter((r) => r.enabled && !r.playlistId)
      .filter((r) => options.due || options.catchUp || options.routineIds.includes(r.id));
    if (missing.length) {
      console.error(
        `\nNo playlist id set for: ${missing.map((r) => r.id).join(", ")}.\n` +
          "Create the playlist once on YouTube, put its id in your config file, and commit that.\n" +
          "Pass --allow-create only if you accept a new playlist being created.",
      );
      process.exit(2);
    }
  }

  const runs: Run[] = [];
  const skipped: RoutineSchedule[] = [];
  if (options.catchUp) {
    const result = await runCatchUpRoutines("cron");
    runs.push(...result.ran);
    skipped.push(...result.skipped);
    for (const skip of result.skipped) console.log(`skipped   ${skip.routineId} — ${skip.reason}`);
  } else if (options.due) {
    const result = await runDueRoutines("cron");
    runs.push(...result.ran);
    skipped.push(...result.skipped);
    for (const skip of result.skipped) console.log(`skipped   ${skip.routineId} — ${skip.reason}`);
  }
  for (const routineId of options.routineIds) {
    const routine = store.config.routines.find((r) => r.id === routineId);
    if (routine && !runsOnDay(routine, routine.timezone)) {
      const skip: RoutineSchedule = {
        routineId,
        enabled: routine.enabled,
        nextRunAt: "",
        dueSince: "",
        shouldRun: false,
        reason: "Not scheduled today",
      };
      skipped.push(skip);
      console.log(`skipped   ${routineId} — ${skip.reason}`);
      continue;
    }
    if (routine && !hasActiveSlotsToday(routine)) {
      const skip: RoutineSchedule = {
        routineId,
        enabled: routine.enabled,
        nextRunAt: "",
        dueSince: "",
        shouldRun: false,
        reason: "No slots scheduled today",
      };
      skipped.push(skip);
      console.log(`skipped   ${routineId} — ${skip.reason}`);
      continue;
    }
    runs.push(await syncRoutine(routineId, { trigger: "cron", dryRun: options.dryRun }));
  }

  runs.forEach(report);

  if (options.jsonOut) {
    const { writeFileSync } = await import("node:fs");
    writeFileSync(
      options.jsonOut,
      JSON.stringify({ runs, skipped }, null, 2),
      "utf8",
    );
  }

  const runsToNotify = runs.filter(shouldNotifyRun);
  if (options.notify && runsToNotify.length > 0) {
    const to = process.env.NOTIFY_EMAIL_TO?.trim();
    if (!to) {
      console.error("\nEmail skipped: set NOTIFY_EMAIL_TO.");
    } else {
      const report = formatRunReport(runsToNotify);
      await sendEmail({ to, ...report });
      console.log(`\nemail     sent to ${to}`);
    }
  } else if (options.notify && runs.length > 0 && runsToNotify.length === 0) {
    console.log("\nemail     skipped (playlist already up to date)");
  }

  if (runs.some((run) => run.status === "failed")) process.exit(1);
  // "partial" usually means today's video is not published yet, which is an
  // expected outcome for an early attempt rather than a failure.
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
