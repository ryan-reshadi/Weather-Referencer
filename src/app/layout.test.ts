import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import RootLayout, { metadata, viewport } from "./layout";

describe("RootLayout", () => {
  it("wraps the app in the document shell", () => {
    const html = renderToStaticMarkup(
      createElement(RootLayout, null, createElement("p", null, "Page content")),
    );

    expect(html).toContain('<html lang="en" class="h-full">');
    expect(html).toContain('<body class="min-h-full">');
    expect(html).toContain("Page content");
  });

  it("defines the shared document metadata and viewport", () => {
    expect(metadata).toMatchObject({
      title: {
        default: "Weather Referencer",
        template: "%s · Weather Referencer",
      },
      applicationName: "Weather Referencer",
    });
    expect(metadata.description).toContain("Five-day weather");
    expect(viewport).toMatchObject({
      width: "device-width",
      initialScale: 1,
    });
    expect(viewport.themeColor).toEqual([
      { media: "(prefers-color-scheme: light)", color: "#f4f1e9" },
      { media: "(prefers-color-scheme: dark)", color: "#101820" },
    ]);
  });
});
