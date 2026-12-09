const GENERIC_SIGN_IN_BODY = {
  message: "Invalid email or password",
  code: "INVALID_EMAIL_OR_PASSWORD",
};

/**
 * Better Auth answers a correct password on an unverified account with
 * `403 EMAIL_NOT_VERIFIED`, while a wrong password gets `401`. A scripted
 * caller can compare the two and learn that an address is registered, which is
 * exactly the enumeration this change is meant to close.
 *
 * The verification email is still sent before the error (sendOnSignIn), so the
 * response is rewritten to the ordinary wrong-password reply. Nothing is left
 * on the wire to tell the two cases apart.
 */
export async function maskUnverifiedSignIn(
  pathname: string,
  response: Response,
): Promise<Response> {
  if (!pathname.endsWith("/sign-in/email") || response.status !== 403) {
    return response;
  }

  let body: unknown;

  try {
    body = await response.clone().json();
  } catch {
    return response;
  }

  if (
    !body ||
    typeof body !== "object" ||
    !("code" in body) ||
    body.code !== "EMAIL_NOT_VERIFIED"
  ) {
    return response;
  }

  return Response.json(GENERIC_SIGN_IN_BODY, {
    status: 401,
    headers: { "Cache-Control": "no-store" },
  });
}
