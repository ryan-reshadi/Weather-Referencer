import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { VISION_READS_PER_DAY } from "@/lib/rate-limit";
import { MAX_IMPORT_ENTRIES, MAX_IMPORT_PHOTOS } from "./bulk-import";

/**
 * The dialog tells the person that each photo costs one of their daily reads,
 * so a batch must never outgrow the day. Nothing else enforces the link between
 * these two numbers, and a batch that broke it would fail halfway through with
 * a quota error instead of saying so before it started.
 */
describe("folder import caps", () => {
  it("keeps one batch inside a day of photo reads", () => {
    expect(MAX_IMPORT_PHOTOS).toBe(VISION_READS_PER_DAY);
    expect(MAX_IMPORT_ENTRIES).toBe(MAX_IMPORT_PHOTOS);
  });
});
