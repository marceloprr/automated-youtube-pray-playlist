import { NextResponse } from "next/server";
import { getAutomationInfo } from "@/lib/automation";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await getAutomationInfo());
}
