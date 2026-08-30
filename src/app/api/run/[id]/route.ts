import { NextResponse } from "next/server";
import { syncRoutine } from "@/lib/agent";
import { getStore } from "@/lib/store";
import { runsOnDay } from "@/lib/time";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { dryRun?: boolean };

  const store = await getStore();
  const routine = store.config.routines.find((r) => r.id === id);
  if (!routine) {
    return NextResponse.json({ error: `Unknown routine "${id}"` }, { status: 404 });
  }
  if (!runsOnDay(routine, routine.timezone)) {
    return NextResponse.json({ error: "Not scheduled today" }, { status: 409 });
  }

  try {
    const run = await syncRoutine(id, { trigger: "manual", dryRun: Boolean(body.dryRun) });
    return NextResponse.json({ run });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 400 },
    );
  }
}
