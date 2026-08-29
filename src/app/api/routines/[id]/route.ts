import { NextResponse } from "next/server";
import { mutateStore } from "@/lib/store";
import { evaluateRoutine } from "@/lib/scheduler";
import { applyRoutinePatch } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const patch = await request.json().catch(() => ({}));

  const updated = await mutateStore((store) => {
    const index = store.config.routines.findIndex((r) => r.id === id);
    if (index === -1) return null;
    const next = applyRoutinePatch(store.config.routines[index], patch);
    store.config.routines[index] = next;
    return next;
  });

  if (!updated) {
    return NextResponse.json({ error: `Unknown routine "${id}"` }, { status: 404 });
  }
  return NextResponse.json({ routine: updated, schedule: evaluateRoutine(updated) });
}
