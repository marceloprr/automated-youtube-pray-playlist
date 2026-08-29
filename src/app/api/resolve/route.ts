import { NextResponse } from "next/server";
import { getYouTubeClient } from "@/lib/youtube";

export const dynamic = "force-dynamic";

const VIDEO_ID = /(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{6,})/;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { type?: string; query?: string };
  const query = (body.query ?? "").trim();
  if (!query) return NextResponse.json({ error: "Provide a link, handle or ID." }, { status: 400 });

  const client = getYouTubeClient();

  try {
    if (body.type === "video") {
      const videoId = VIDEO_ID.exec(query)?.[1] ?? query;
      const [video] = await client.getVideos([videoId]);
      if (!video) return NextResponse.json({ error: "No video found for that link." }, { status: 404 });
      return NextResponse.json({ video });
    }

    const channel = await client.resolveChannel(query);
    if (!channel) {
      return NextResponse.json({ error: "No channel found for that link." }, { status: 404 });
    }
    return NextResponse.json({ channel });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 502 },
    );
  }
}
