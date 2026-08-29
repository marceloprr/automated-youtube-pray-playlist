import { NextResponse } from "next/server";
import { runDueRoutines } from "@/lib/scheduler";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return true;
  const header = request.headers.get("authorization");
  const url = new URL(request.url);
  return header === `Bearer ${secret}` || url.searchParams.get("secret") === secret;
}

async function handle(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { ran, skipped } = await runDueRoutines("cron");
  return NextResponse.json({
    ran: ran.map((r) => ({
      routineId: r.routineId,
      status: r.status,
      playlistUrl: r.playlistUrl,
      warnings: r.warnings,
      error: r.error,
    })),
    skipped: skipped.map((s) => ({ routineId: s.routineId, reason: s.reason })),
  });
}

export const GET = handle;
export const POST = handle;
