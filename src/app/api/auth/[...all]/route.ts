import { NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { methodNotAllowed } from "@/lib/http/method-not-allowed";
import { auth } from "@/lib/auth";

const handlers = toNextJsHandler(auth);

/** Better Auth answers an unknown path with an empty 404; this API is JSON. */
async function withErrorBody(response: Response) {
  if (response.status !== 404) return response;

  const body = await response.clone().text();

  return body.trim()
    ? response
    : NextResponse.json({ error: "Not found." }, { status: 404 });
}

export async function GET(request: Request) {
  return withErrorBody(await handlers.GET(request));
}

export async function POST(request: Request) {
  return withErrorBody(await handlers.POST(request));
}

function unsupportedMethod() {
  return methodNotAllowed("GET, POST");
}

export const PUT = unsupportedMethod;
export const PATCH = unsupportedMethod;
export const DELETE = unsupportedMethod;
