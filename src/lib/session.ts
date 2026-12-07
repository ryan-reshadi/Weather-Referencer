import "server-only";

import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { signInPath } from "@/lib/routing";

/**
 * The layout and the page both gate on the session, so one request should
 * verify it once. React's cache is per request in server rendering and a plain
 * call elsewhere, which keeps tests and server actions unchanged.
 */
const readSession = cache(async () => {
  const requestHeaders = await headers();
  return auth.api.getSession({ headers: requestHeaders });
});

export function getSession() {
  return readSession();
}

export async function requireSession() {
  const session = await readSession();

  if (!session) {
    const requestedPath = (await headers()).get("x-pathname");

    redirect(requestedPath ? signInPath(requestedPath) : "/");
  }

  return session;
}

export async function getSessionFromRequest(request: Request) {
  return auth.api.getSession({ headers: request.headers });
}
