import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type SignInProps = {
  configured: boolean;
  callbackURL?: string;
  label?: string;
  showNote?: boolean;
};

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
  signIn: vi.fn<(props: SignInProps) => string>(() => "signin"),
}));

vi.mock("@/lib/session", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/auth", () => ({ googleConfigured: false }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/components/sign-in-button", () => ({
  SignInButton: mocks.signIn,
}));

import Home from "./page";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSession.mockResolvedValue(null);
});

async function renderHome(params: Record<string, string> = {}) {
  const page = await Home({ searchParams: Promise.resolve(params) });
  return renderToStaticMarkup(page);
}

describe("Home", () => {
  it("renders the landing page with the default destination", async () => {
    const html = await renderHome();

    expect(html).toContain("Dress for the sky.");
    expect(html).toContain("Weather data by Open-Meteo");
    expect(mocks.signIn.mock.calls[2]?.[0]).toMatchObject({
      label: "Start with Google",
      showNote: false,
    });
    expect(mocks.signIn).toHaveBeenCalledTimes(3);
    expect(mocks.signIn.mock.calls.map(([props]) => props.callbackURL)).toEqual([
      "/forecast",
      "/forecast",
      "/forecast",
    ]);
    expect(
      mocks.signIn.mock.calls.every(([props]) => props.configured === false),
    ).toBe(true);
  });

  it("preserves an allowed next destination for every sign-in control", async () => {
    await renderHome({ next: "/wardrobe?tab=all" });

    expect(mocks.signIn.mock.calls.map(([props]) => props.callbackURL)).toEqual([
      "/wardrobe?tab=all",
      "/wardrobe?tab=all",
      "/wardrobe?tab=all",
    ]);
  });

  it("rejects an external next destination", async () => {
    await renderHome({ next: "https://example.com" });

    expect(mocks.signIn.mock.calls.map(([props]) => props.callbackURL)).toEqual([
      "/forecast",
      "/forecast",
      "/forecast",
    ]);
  });

  it("redirects a signed-in visitor to the requested destination", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "user-1" } });

    await expect(
      Home({ searchParams: Promise.resolve({ next: "/wardrobe?tab=all" }) }),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.redirect).toHaveBeenCalledWith("/wardrobe?tab=all");
    expect(mocks.signIn).not.toHaveBeenCalled();
  });
});
