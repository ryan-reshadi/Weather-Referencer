import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { signInPath } from "@/lib/routing";

export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

export async function requireSession() {
  const session = await getSession();

  if (!session) {
    const requestHeaders = await headers();
    const requestedPath = requestHeaders.get("x-pathname");

    redirect(requestedPath ? signInPath(requestedPath) : "/");
  }

  return session;
}

export async function getSessionFromRequest(request: Request) {
  return auth.api.getSession({ headers: request.headers });
}
