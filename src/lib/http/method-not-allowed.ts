import { NextResponse } from "next/server";

/** One JSON shape for a method the route does not serve. */
export function methodNotAllowed(allow: string) {
  return NextResponse.json(
    { error: "Method not allowed." },
    { status: 405, headers: { Allow: allow } },
  );
}
