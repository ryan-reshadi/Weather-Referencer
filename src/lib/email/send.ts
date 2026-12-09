import "server-only";

import type { EmailMessage } from "./templates";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 10_000;

const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
const from = process.env.EMAIL_FROM?.trim() ?? "";

/**
 * Verification and reset turn on only when both values are present. A deploy
 * that lands before the mailer is configured keeps the old behavior instead of
 * writing accounts that can never receive the link that unlocks them.
 */
export const mailConfigured = Boolean(apiKey && from);

/**
 * Sends one message through Resend's HTTPS API. The key never leaves the
 * server, and a provider error is reported by status only: its body can quote
 * the recipient address, which does not belong in logs.
 */
export async function sendEmail({
  to,
  message,
}: {
  to: string;
  message: EmailMessage;
}) {
  if (!mailConfigured) throw new Error("Email is not configured.");

  const response = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`The email service rejected the message (${response.status}).`);
  }
}
