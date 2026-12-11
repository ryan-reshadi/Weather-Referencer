import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
  emailEnabled: { value: true },
  form: vi.fn<(props: { defaultEmail?: string; next: string }) => string>(
    () => "resend-form",
  ),
}));

vi.mock("@/lib/session", () => ({ getSession: mocks.getSession }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/auth", () => ({
  get emailEnabled() {
    return mocks.emailEnabled.value;
  },
}));
vi.mock("@/components/resend-verification-form", () => ({
  ResendVerificationForm: mocks.form,
}));

import VerifyEmailPage from "./page";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSession.mockResolvedValue(null);
  mocks.emailEnabled.value = true;
});

async function render(params: Record<string, string> = {}) {
  return renderToStaticMarkup(
    await VerifyEmailPage({ searchParams: Promise.resolve(params) }),
  );
}

describe("VerifyEmailPage", () => {
  it("asks for the inbox and offers a new link", async () => {
    const html = await render({ next: "/wardrobe?tab=all" });

    expect(html).toContain("Check your inbox");
    expect(mocks.form.mock.calls[0]?.[0]).toEqual({
      defaultEmail: undefined,
      next: "/wardrobe?tab=all",
    });
  });

  it("explains an expired link", async () => {
    const html = await render({ error: "TOKEN_EXPIRED" });

    expect(html).toContain("That link has expired.");
    expect(mocks.form).toHaveBeenCalled();
  });

  it("prefills the address from the query string", async () => {
    await render({ email: "person@example.com" });

    expect(mocks.form.mock.calls[0]?.[0]).toEqual({
      defaultEmail: "person@example.com",
      next: "/forecast",
    });
  });

  it("sends a verified visitor on to the app", async () => {
    mocks.getSession.mockResolvedValue({
      user: { email: "person@example.com", emailVerified: true },
    });

    await expect(
      VerifyEmailPage({
        searchParams: Promise.resolve({ next: "/wardrobe?tab=all" }),
      }),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.redirect).toHaveBeenCalledWith("/wardrobe?tab=all");
    expect(mocks.form).not.toHaveBeenCalled();
  });

  it("explains when email delivery is off", async () => {
    mocks.emailEnabled.value = false;

    const html = await render();

    expect(html).toContain("Email verification is not available yet");
    expect(mocks.form).not.toHaveBeenCalled();
  });
});
