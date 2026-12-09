import "server-only";

import { sendEmail } from "./send";
import { passwordResetEmail, verificationEmail } from "./templates";

type MailUser = { email: string; name?: string | null };

/**
 * The two messages Better Auth asks for. Kept apart from the auth config so
 * the callbacks stay one line each and the wording lives in one place.
 */
export async function sendVerificationMail({
  user,
  url,
}: {
  user: MailUser;
  url: string;
}) {
  await sendEmail({
    to: user.email,
    message: verificationEmail({ name: user.name, url }),
  });
}

export async function sendPasswordResetMail({
  user,
  url,
}: {
  user: MailUser;
  url: string;
}) {
  await sendEmail({
    to: user.email,
    message: passwordResetEmail({ name: user.name, url }),
  });
}
