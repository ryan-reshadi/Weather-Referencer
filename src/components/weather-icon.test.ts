import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherIconKey } from "@/lib/weather/types";
import { WeatherIcon } from "./weather-icon";

const ICONS: WeatherIconKey[] = [
  "sun",
  "partly-cloudy",
  "cloud",
  "fog",
  "drizzle",
  "rain",
  "snow",
  "thunder",
  "sleet",
];

describe("WeatherIcon", () => {
  it("renders every supported icon", () => {
    for (const icon of ICONS) {
      const html = renderToStaticMarkup(createElement(WeatherIcon, { icon }));
      expect(html).toContain("<svg");
    }
  });

  it("hides decorative icons from assistive technology", () => {
    const html = renderToStaticMarkup(
      createElement(WeatherIcon, { icon: "sun" }),
    );

    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('role="img"');
  });

  it("exposes a labeled icon as an image", () => {
    const html = renderToStaticMarkup(
      createElement(WeatherIcon, {
        icon: "rain",
        label: "Light rain",
        className: "size-6 text-rain",
      }),
    );

    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Light rain"');
    expect(html).not.toContain("aria-hidden");
    expect(html).toContain("size-6 text-rain");
  });
});
