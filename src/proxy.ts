import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const sessionCookie = getSessionCookie(request);
  const requestedPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;

  if (!sessionCookie) {
    const url = new URL("/", request.url);
    url.searchParams.set("next", requestedPath);
    return NextResponse.redirect(url);
  }

  // The session cookie can outlive its session row, so pass the page along for
  // the server-side session gate to redirect back to it after signing in.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", requestedPath);

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    "/forecast/:path*",
    "/wardrobe/:path*",
    "/profile/:path*",
    "/settings/:path*",
  ],
};
