import { NextResponse } from "next/server";
import { planRoutine } from "@/lib/agent";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const store = await getStore();
  const routine = store.config.routines.find((r) => r.id === id);
  if (!routine) return NextResponse.json({ error: `Unknown routine "${id}"` }, { status: 404 });

  try {
    const plan = await planRoutine(routine);
    return NextResponse.json({ plan });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 502 },
    );
  }
}
