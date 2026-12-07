import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import RootError from "./error";

describe("RootError", () => {
  it("renders the app's error state outside the app group", () => {
    const html = renderToStaticMarkup(
      RootError({ error: new Error("boom"), reset: vi.fn() }),
    );

    expect(html).toContain("Something went sideways.");
    expect(html).toContain("Try again");
  });
});
