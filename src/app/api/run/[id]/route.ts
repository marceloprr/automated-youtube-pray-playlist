import { NextResponse } from "next/server";
import { syncRoutine } from "@/lib/agent";
import { shouldNotifyRun } from "@/lib/notify-run";
import { formatRunReport } from "@/lib/run-report";
import { emailConfigured, sendEmail } from "@/lib/send-email";
import { getStore } from "@/lib/store";
import { runsOnDay } from "@/lib/time";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { dryRun?: boolean; notify?: boolean };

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

    let emailSent = false;
    let emailError: string | undefined;
    if (body.notify) {
      const to = process.env.NOTIFY_EMAIL_TO?.trim();
      if (!to) {
        emailError = "Set NOTIFY_EMAIL_TO to send email.";
      } else if (!emailConfigured()) {
        emailError = "Set NOTIFY_SMTP_USER and NOTIFY_SMTP_PASS to send email.";
      } else if (!shouldNotifyRun(run)) {
        emailError = "Playlist was already up to date — no email sent.";
      } else {
        try {
          const report = formatRunReport([run]);
          await sendEmail({ to, ...report });
          emailSent = true;
        } catch (error) {
          emailError = error instanceof Error ? error.message : String(error);
        }
      }
    }

    return NextResponse.json({ run, emailSent, emailError });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 400 },
    );
  }
}
