import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  header: vi.fn<(props: { user: { id: string; email: string } }) => string>(
    () => "header",
  ),
}));

vi.mock("@/lib/session", () => ({ requireSession: mocks.requireSession }));
vi.mock("@/components/app-header", () => ({ AppHeader: mocks.header }));

import AppLayout from "./layout";

const USER = { id: "user-1", email: "person@example.com" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireSession.mockResolvedValue({ user: USER });
});

describe("AppLayout", () => {
  it("renders the authenticated header and page content", async () => {
    const layout = await AppLayout({
      children: createElement("p", null, "Page content"),
    });
    const html = renderToStaticMarkup(layout);

    expect(html).toContain("header");
    expect(html).toContain("Page content");
    expect(html).toContain("Weather data by Open-Meteo");
    expect(mocks.header.mock.calls[0]?.[0]).toEqual({ user: USER });
  });

  it("does not render the layout when the session gate redirects", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(
      AppLayout({ children: createElement("p", null, "Page content") }),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.header).not.toHaveBeenCalled();
  });
});
