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
import { getStore } from "@/lib/store";
import { runDueRoutines } from "@/lib/scheduler";
import type { Run } from "@/lib/types";
import { credentialStatus } from "@/lib/youtube";

type Options = {
  routineIds: string[];
  due: boolean;
  dryRun: boolean;
  allowCreate: boolean;
};

function parseArgs(argv: string[]): Options {
  const options: Options = { routineIds: [], due: false, dryRun: false, allowCreate: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--routine" || arg === "-r") options.routineIds.push(argv[++i] ?? "");
    else if (arg === "--due") options.due = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--allow-create") options.allowCreate = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "Usage: npm run agent -- [options]",
          "",
          "  -r, --routine <id>  Build this routine now (repeatable)",
          "      --due           Build only the routines whose time has come",
          "      --dry-run       Report what would change without writing",
          "      --allow-create  Permit creating a playlist that does not exist yet",
        ].join("\n"),
      );
      process.exit(0);
    }
  }
  if (!options.routineIds.length && !options.due) options.due = true;
  return options;
}

function report(run: Run): void {
  const heading = `${run.routineName}: ${run.status}`;
  console.log(`\n${heading}`);
  console.log("-".repeat(heading.length));
  if (run.playlistUrl) console.log(`playlist  ${run.playlistUrl}`);
  for (const [index, video] of run.videos.entries()) {
    console.log(`  ${index + 1}. ${video.title}`);
  }
  const changes = run.ops.filter((op) => op.action !== "keep");
  console.log(changes.length ? `changes   ${changes.map((o) => o.action).join(", ")}` : "changes   none");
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
      .filter((r) => options.due || options.routineIds.includes(r.id));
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
  if (options.due) {
    const { ran, skipped } = await runDueRoutines("cron");
    runs.push(...ran);
    for (const skip of skipped) console.log(`skipped   ${skip.routineId} — ${skip.reason}`);
  }
  for (const routineId of options.routineIds) {
    runs.push(await syncRoutine(routineId, { trigger: "cron", dryRun: options.dryRun }));
  }

  runs.forEach(report);

  if (runs.some((run) => run.status === "failed")) process.exit(1);
  // "partial" usually means today's video is not published yet, which is an
  // expected outcome for an early attempt rather than a failure.
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
