import { createAnalyzeHandler } from "@/lib/vision/analyze-route";

const handlers = createAnalyzeHandler();

export const POST = handlers.POST;
export const GET = handlers.GET;
export const PUT = handlers.PUT;
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;
