import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined }),
}));

import { ForecastErrorState } from "./forecast-error";

function render(props: { label: string; message: string }) {
  return renderToStaticMarkup(createElement(ForecastErrorState, props));
}

describe("ForecastErrorState", () => {
  const html = render({
    label: "Portland, Oregon, US",
    message: "The weather service could not be reached.",
  });

  it("offers exactly one place to search again", () => {
    expect(html.match(/role="combobox"/g) ?? []).toHaveLength(1);
  });

  it("shows the failed place, the reason, and a way to start over", () => {
    expect(html).toContain("Portland, Oregon, US");
    expect(html).toContain("We could not load that forecast.");
    expect(html).toContain("The weather service could not be reached.");
    expect(html).toContain("Start over");
    expect(html).toContain('href="/forecast"');
  });
});
