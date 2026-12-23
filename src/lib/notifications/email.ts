import nodemailer from "nodemailer";

export type SendNotificationEmailInput = {
  to: string;
  subject: string;
  body: string;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Sends a notification email through the same SMTP settings as src/lib/mail.
 * Throws on missing configuration or transport failure so callers can record
 * a FAILED message.
 */
export async function sendNotificationEmail({
  to,
  subject,
  body,
}: SendNotificationEmailInput): Promise<void> {
  const host = process.env.SMTP_HOST?.trim();
  if (!host) {
    throw new Error("smtp_not_configured");
  }
  const portValue = Number(process.env.SMTP_PORT ?? "1025");
  const port = Number.isFinite(portValue) && portValue > 0 ? portValue : 1025;
  const secure = (process.env.SMTP_SECURE ?? "false").toLowerCase() === "true";
  const user = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASSWORD;
  const from = process.env.MAIL_FROM?.trim() || "hello@example.com";
  const transport = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user ? { user, pass: password } : undefined,
  });
  try {
    await transport.sendMail({
      from,
      to,
      subject,
      text: body,
      html: `<div>${escapeHtml(body).replace(/\n/g, "<br/>")}</div>`,
    });
  } finally {
    transport.close();
  }
}
