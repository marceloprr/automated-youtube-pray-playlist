import { NextResponse } from "next/server";
import { getStore, isEphemeral } from "@/lib/store";
import { getSchedules, schedulerRunning } from "@/lib/scheduler";
import { credentialStatus } from "@/lib/youtube";
import { COMMON_TIMEZONES } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = await getStore();
  const status = credentialStatus();

  return NextResponse.json({
    now: new Date().toISOString(),
    readSource: status.readSource,
    writeTarget: status.writeTarget,
    hasApiKey: status.hasApiKey,
    hasOAuth: status.hasOAuth,
    ephemeral: await isEphemeral(),
    schedulerEnabled: process.env.PRAYER_ENABLE_SCHEDULER === "1",
    schedulerRunning: schedulerRunning(),
    routines: store.config.routines,
    runs: store.runs.slice(0, 25),
    schedules: await getSchedules(),
    timezones: COMMON_TIMEZONES,
  });
}
