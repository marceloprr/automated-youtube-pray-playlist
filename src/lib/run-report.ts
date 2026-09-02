import type { Run } from "@/lib/types";
import type { RoutineSchedule } from "@/lib/scheduler";
import { formatOpsDetails, formatOpsDetailsHtml } from "@/lib/op-details";

const STATUS_LABEL = {
  success: "Built",
  partial: "Partial",
  failed: "Failed",
} as const;

function summarizeOps(run: Run): string {
  const counts = run.ops.reduce<Record<string, number>>((acc, op) => {
    acc[op.action] = (acc[op.action] ?? 0) + 1;
    return acc;
  }, {});
  const parts: string[] = [];
  if (counts["create-playlist"]) parts.push("playlist created");
  if (counts.add) parts.push(`${counts.add} added`);
  if (counts.remove) parts.push(`${counts.remove} removed`);
  if (counts.move) parts.push(`${counts.move} reordered`);
  if (!parts.length) return counts.keep ? "already up to date" : "no changes";
  return parts.join(", ");
}

function formatRunText(run: Run): string[] {
  const lines = [
    `${run.routineName} — ${STATUS_LABEL[run.status]}`,
    run.playlistUrl ? `Playlist: ${run.playlistUrl}` : "Playlist: (none)",
  ];
  if (run.videos.length) {
    lines.push("Videos:");
    for (const [index, video] of run.videos.entries()) {
      lines.push(`  ${index + 1}. ${video.title}`);
    }
  } else {
    lines.push("Videos: (none)");
  }
  lines.push(`Changes: ${summarizeOps(run)}`);
  lines.push(...formatOpsDetails(run));
  for (const warning of run.warnings) lines.push(`Note: ${warning}`);
  if (run.error) lines.push(`Error: ${run.error}`);
  return lines;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatRunHtml(run: Run): string {
  const items = run.videos
    .map((video, index) => `<li>${escapeHtml(`${index + 1}. ${video.title}`)}</li>`)
    .join("");
  const warnings = run.warnings
    .map((warning) => `<li>${escapeHtml(warning)}</li>`)
    .join("");
  const playlist = run.playlistUrl
    ? `<p><a href="${escapeHtml(run.playlistUrl)}">${escapeHtml(run.playlistUrl)}</a></p>`
    : "<p>No playlist link.</p>";

  return [
    `<h2>${escapeHtml(run.routineName)} — ${STATUS_LABEL[run.status]}</h2>`,
    playlist,
    items ? `<ol>${items}</ol>` : "<p>No videos.</p>",
    `<p><strong>Changes:</strong> ${escapeHtml(summarizeOps(run))}</p>`,
    formatOpsDetailsHtml(run),
    warnings ? `<ul>${warnings}</ul>` : "",
    run.error ? `<p><strong>Error:</strong> ${escapeHtml(run.error)}</p>` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

const PERIOD_LABEL: Record<string, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
};

function periodLabel(run: Run): string {
  return PERIOD_LABEL[run.routineId] ?? run.routineName;
}

export function formatRunReport(
  runs: Run[],
  skipped: RoutineSchedule[] = [],
): { subject: string; text: string; html: string } {
  const failed = runs.some((run) => run.status === "failed");
  const partial = runs.some((run) => run.status === "partial");
  const status =
    runs.length === 0
      ? "No routines ran"
      : failed
        ? "Failed"
        : partial
          ? "Partial"
          : "Built";
  const periods = [...new Set(runs.map(periodLabel))];
  const periodPart = periods.length ? periods.join(", ") : null;
  const subject = periodPart
    ? `Vigil-Mail — ${periodPart} — ${status}`
    : `Vigil-Mail — ${status}`;
  const headline = periodPart ? `${periodPart} playlist · ${status}` : status;

  const textParts = [headline, ""];

  if (!runs.length && !skipped.length) {
    textParts.push("Nothing was due at this time.");
  }

  for (const run of runs) {
    textParts.push(...formatRunText(run), "");
  }

  for (const skip of skipped) {
    textParts.push(`Skipped ${skip.routineId}: ${skip.reason}`, "");
  }

  const htmlParts = [
    `<h1>${escapeHtml(headline)}</h1>`,
    ...runs.map((run) => formatRunHtml(run)),
    skipped.length
      ? `<h2>Skipped</h2><ul>${skipped
          .map((skip) => `<li>${escapeHtml(`${skip.routineId}: ${skip.reason}`)}</li>`)
          .join("")}</ul>`
      : "",
  ];

  return {
    subject,
    text: textParts.join("\n").trim(),
    html: htmlParts.filter(Boolean).join("\n<hr/>\n"),
  };
}
