export type EmailMessage = {
  subject: string;
  text: string;
  html: string;
};

const APP_NAME = "Weather Referencer";
const LINK_LIFETIME = "one hour";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function greeting(name?: string | null) {
  const trimmed = name?.trim();

  return trimmed ? `Hi ${trimmed},` : "Hi there,";
}

/**
 * One plain, light email shell. Mail clients strip most styling, so this keeps
 * to a table, inline rules and a single button. Every value is escaped: the
 * display name comes from an identity provider and the URL from the auth
 * library, and neither should be trusted to carry markup.
 */
function layout({
  heading,
  intro,
  action,
  url,
  footer,
}: {
  heading: string;
  intro: string;
  action: string;
  url: string;
  footer: string;
}) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(heading)}</title>
  </head>
  <body style="margin:0;padding:24px;background:#f4f1e8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f2933;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#fffdf7;border:1px solid #ddd6c4;border-radius:16px;">
      <tr>
        <td style="padding:28px;">
          <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#6b7684;">${APP_NAME}</p>
          <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;">${escapeHtml(heading)}</h1>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#3e4a56;">${escapeHtml(intro)}</p>
          <p style="margin:0 0 24px;">
            <a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#1f2933;color:#fffdf7;font-size:14px;font-weight:600;text-decoration:none;">${escapeHtml(action)}</a>
          </p>
          <p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#6b7684;">If the button does not work, copy this link into your browser:</p>
          <p style="margin:0 0 24px;font-size:12px;line-height:1.5;word-break:break-all;color:#3e4a56;">${escapeHtml(url)}</p>
          <p style="margin:0;padding-top:16px;border-top:1px solid #e7e0d0;font-size:12px;line-height:1.5;color:#6b7684;">${escapeHtml(footer)}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function verificationEmail({
  name,
  url,
}: {
  name?: string | null;
  url: string;
}): EmailMessage {
  const hello = greeting(name);
  const heading = "Confirm your email address";
  const intro = `${hello} confirm this address to finish setting up your account. The link works for ${LINK_LIFETIME}.`;
  const footer =
    "If you did not create an account, ignore this email. Nobody can sign in with this address until it is verified.";

  return {
    subject: `Verify your email for ${APP_NAME}`,
    text: `${hello}\n\nConfirm this address to finish setting up your account. The link works for ${LINK_LIFETIME}.\n\n${url}\n\n${footer}\n`,
    html: layout({
      heading,
      intro,
      action: "Verify email",
      url,
      footer,
    }),
  };
}

export function passwordResetEmail({
  name,
  url,
}: {
  name?: string | null;
  url: string;
}): EmailMessage {
  const hello = greeting(name);
  const heading = "Choose a new password";
  const intro = `${hello} use this link to set a new password. The link works for ${LINK_LIFETIME}.`;
  const footer =
    "If you did not ask for this, ignore the email. Your password stays the same.";

  return {
    subject: `Reset your ${APP_NAME} password`,
    text: `${hello}\n\nUse this link to set a new password. The link works for ${LINK_LIFETIME}.\n\n${url}\n\n${footer}\n`,
    html: layout({
      heading,
      intro,
      action: "Reset password",
      url,
      footer,
    }),
  };
}
