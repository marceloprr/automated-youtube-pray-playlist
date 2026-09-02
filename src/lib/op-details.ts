import type { PlaylistOp, ReconcileSnapshot, Run } from "@/lib/types";

function formatEntry(entry: { videoId: string; title?: string; slotLabel?: string }): string {
  const title = entry.title ? `"${entry.title}"` : "(unknown title)";
  const slot = entry.slotLabel ? ` [${entry.slotLabel}]` : "";
  return `${title} (${entry.videoId})${slot}`;
}

export function formatReconcileSnapshot(snapshot: ReconcileSnapshot): string[] {
  const lines: string[] = ["Playlist comparison:"];
  if (snapshot.current.length) {
    lines.push("  Current:");
    for (const entry of snapshot.current) {
      lines.push(`    ${entry.position + 1}. ${formatEntry(entry)}`);
    }
  } else {
    lines.push("  Current: (empty)");
  }
  if (snapshot.desired.length) {
    lines.push("  Desired:");
    for (const entry of snapshot.desired) {
      lines.push(`    ${entry.position + 1}. ${formatEntry(entry)}`);
    }
  } else {
    lines.push("  Desired: (empty)");
  }
  return lines;
}

export function formatOpDetail(op: PlaylistOp): string | null {
  if (op.action === "create-playlist") {
    return op.title ? `CREATE playlist "${op.title}"` : "CREATE playlist";
  }
  if (op.action === "keep" && op.title === "Already up to date") {
    return op.reason ?? "KEEP — playlist already matches today's plan";
  }
  if (op.action === "keep") return null;

  const label = op.title && op.videoId ? `"${op.title}" (${op.videoId})` : op.videoId ?? op.title ?? "(unknown)";
  const action = op.action.toUpperCase();
  if (op.reason) return `${action} ${label} — ${op.reason}`;

  const position =
    op.action === "remove"
      ? op.from !== undefined
        ? `from position ${op.from + 1}`
        : ""
      : op.to !== undefined
        ? `at position ${op.to + 1}`
        : "";
  return position ? `${action} ${label} ${position}` : `${action} ${label}`;
}

export function formatOpsDetails(run: Run): string[] {
  const lines: string[] = [];
  if (run.reconcile) lines.push(...formatReconcileSnapshot(run.reconcile));

  const changes = run.ops
    .map((op) => formatOpDetail(op))
    .filter((line): line is string => Boolean(line));

  if (changes.length) {
    lines.push("Changes:");
    for (const line of changes) lines.push(`  ${line}`);
  } else if (!run.reconcile) {
    lines.push("Changes: none");
  }

  return lines;
}

export function formatOpsDetailsHtml(run: Run): string {
  const parts: string[] = [];
  if (run.reconcile) {
    const renderList = (label: string, entries: ReconcileSnapshot["current"]) => {
      if (!entries.length) return `<p><strong>${label}:</strong> (empty)</p>`;
      const items = entries
        .map(
          (entry) =>
            `<li>${escapeHtml(`${entry.position + 1}. ${entry.title ?? "(unknown)"} (${entry.videoId})`)}${
              entry.slotLabel ? ` <em>[${escapeHtml(entry.slotLabel)}]</em>` : ""
            }</li>`,
        )
        .join("");
      return `<p><strong>${label}:</strong></p><ol>${items}</ol>`;
    };
    parts.push("<p><strong>Playlist comparison</strong></p>");
    parts.push(renderList("Current", run.reconcile.current));
    parts.push(renderList("Desired", run.reconcile.desired));
  }

  const changes = run.ops
    .map((op) => formatOpDetail(op))
    .filter((line): line is string => Boolean(line));
  if (changes.length) {
    parts.push(
      `<p><strong>Changes</strong></p><ul>${changes
        .map((line) => `<li>${escapeHtml(line)}</li>`)
        .join("")}</ul>`,
    );
  }

  return parts.join("\n");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
