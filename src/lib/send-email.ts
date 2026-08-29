import nodemailer from "nodemailer";

export type EmailPayload = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export function emailConfigured(): boolean {
  return Boolean(
    process.env.NOTIFY_EMAIL_TO?.trim() &&
      process.env.NOTIFY_SMTP_USER?.trim() &&
      process.env.NOTIFY_SMTP_PASS?.trim(),
  );
}

export async function sendEmail(payload: EmailPayload): Promise<void> {
  const user = process.env.NOTIFY_SMTP_USER?.trim();
  const pass = process.env.NOTIFY_SMTP_PASS?.trim();
  if (!user || !pass) {
    throw new Error("Set NOTIFY_SMTP_USER and NOTIFY_SMTP_PASS to send email.");
  }

  const host = process.env.NOTIFY_SMTP_HOST?.trim() || "smtp.gmail.com";
  const port = Number(process.env.NOTIFY_SMTP_PORT || 465);
  const fromAddress = process.env.NOTIFY_EMAIL_FROM?.trim() || user;
  const fromName = process.env.NOTIFY_EMAIL_FROM_NAME?.trim() || "Vigil-Mail";
  const from = `${fromName} <${fromAddress}>`;

  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transport.sendMail({
    from,
    to: payload.to,
    subject: payload.subject,
    text: payload.text,
    html: payload.html,
  });
}
