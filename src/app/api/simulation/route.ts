import { NextResponse } from "next/server";
import { mutateStore } from "@/lib/store";
import { credentialStatus } from "@/lib/youtube";

export const dynamic = "force-dynamic";

/** Clears the locally simulated playlists and the run history. */
export async function POST() {
  if (credentialStatus().writeTarget !== "simulated") {
    return NextResponse.json(
      { error: "Simulated playlists are not in use — the agent is writing to YouTube." },
      { status: 400 },
    );
  }

  await mutateStore((store) => {
    store.simulated = { playlists: {} };
    store.createdPlaylists = {};
    store.runs = [];
    for (const routine of store.config.routines) {
      routine.playlistId = undefined;
      routine.lastRunAt = undefined;
      routine.lastRunStatus = undefined;
      routine.lastSuccessAt = undefined;
    }
  });

  return NextResponse.json({ ok: true });
}
