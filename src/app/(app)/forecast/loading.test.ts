import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ForecastLoading from "./loading";

describe("ForecastLoading", () => {
  it("renders an accessible busy state while the forecast loads", () => {
    const html = renderToStaticMarkup(createElement(ForecastLoading));

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Loading the five-day forecast.");
  });
});
