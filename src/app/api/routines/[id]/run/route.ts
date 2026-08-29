import { NextResponse } from "next/server";
import { syncRoutine } from "@/lib/agent";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { dryRun?: boolean };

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
