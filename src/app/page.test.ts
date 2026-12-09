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
  googleConfigured: { value: false },
  emailEnabled: { value: false },
  signIn: vi.fn<(props: SignInProps) => string>(() => "signin"),
  authForm: vi.fn<(props: { callbackURL?: string; mailEnabled?: boolean }) => string>(
    () => "authform",
  ),
}));

vi.mock("@/lib/session", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/auth", () => ({
  get googleConfigured() {
    return mocks.googleConfigured.value;
  },
  get emailEnabled() {
    return mocks.emailEnabled.value;
  },
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/components/sign-in-button", () => ({
  SignInButton: mocks.signIn,
}));
vi.mock("@/components/auth-form", () => ({
  AuthForm: mocks.authForm,
}));

import Home from "./page";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSession.mockResolvedValue(null);
  mocks.googleConfigured.value = false;
  mocks.emailEnabled.value = false;
});

async function renderHome(params: Record<string, string> = {}) {
  const page = await Home({ searchParams: Promise.resolve(params) });
  return renderToStaticMarkup(page);
}

describe("Home", () => {
  it("renders the credential form and links the header to it", async () => {
    const html = await renderHome();

    expect(html).toContain("Dress for the sky.");
    expect(html).toContain("Weather data by Open-Meteo");
    expect(html).toContain('id="sign-in"');
    expect(html).toContain('href="#sign-in"');
    expect(mocks.authForm).toHaveBeenCalledTimes(1);
    expect(mocks.authForm.mock.calls[0]?.[0]).toEqual({
      callbackURL: "/forecast",
      mailEnabled: false,
    });
  });

  it("turns the form's mail features on when email delivery is configured", async () => {
    mocks.emailEnabled.value = true;

    await renderHome();

    expect(mocks.authForm.mock.calls[0]?.[0]).toEqual({
      callbackURL: "/forecast",
      mailEnabled: true,
    });
  });

  it("hides the Google button until both credentials are configured", async () => {
    await renderHome();

    expect(mocks.signIn).not.toHaveBeenCalled();
  });

  it("shows the Google button above the form once configured", async () => {
    mocks.googleConfigured.value = true;

    const html = await renderHome();

    expect(html).toContain("or");
    expect(mocks.signIn).toHaveBeenCalledTimes(1);
    expect(mocks.signIn.mock.calls[0]?.[0]).toEqual({
      configured: true,
      callbackURL: "/forecast",
      showNote: false,
    });
  });

  it("preserves an allowed next destination for the form and Google", async () => {
    mocks.googleConfigured.value = true;

    await renderHome({ next: "/wardrobe?tab=all" });

    expect(mocks.authForm.mock.calls[0]?.[0]).toEqual({
      callbackURL: "/wardrobe?tab=all",
      mailEnabled: false,
    });
    expect(mocks.signIn.mock.calls[0]?.[0]).toMatchObject({
      callbackURL: "/wardrobe?tab=all",
    });
  });

  it("rejects an external next destination", async () => {
    await renderHome({ next: "https://example.com" });

    expect(mocks.authForm.mock.calls[0]?.[0]).toEqual({
      callbackURL: "/forecast",
      mailEnabled: false,
    });
  });

  it("explains a failed Google round-trip from the query string", async () => {
    const html = await renderHome({ error: "account_not_linked" });

    expect(html).toContain('role="alert"');
    expect(html).toContain(
      "An account with this email already exists but is not connected to Google.",
    );
  });

  it("uses a generic sentence for an unrecognized OAuth error", async () => {
    const html = await renderHome({ error: "surprise" });

    expect(html).toContain(
      "Sign-in with Google did not complete. Try again, or use your email and password.",
    );
  });

  it("shows no notice when the round-trip did not fail", async () => {
    const html = await renderHome();

    expect(html).not.toContain('role="alert"');
  });

  it("redirects a signed-in visitor to the requested destination", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "user-1" } });

    await expect(
      Home({ searchParams: Promise.resolve({ next: "/wardrobe?tab=all" }) }),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.redirect).toHaveBeenCalledWith("/wardrobe?tab=all");
    expect(mocks.authForm).not.toHaveBeenCalled();
    expect(mocks.signIn).not.toHaveBeenCalled();
  });
});
