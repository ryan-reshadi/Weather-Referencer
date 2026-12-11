import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  emailEnabled: { value: true },
  form: vi.fn<(props: { token: string; next: string }) => string>(
    () => "reset-form",
  ),
}));

vi.mock("@/lib/auth", () => ({
  get emailEnabled() {
    return mocks.emailEnabled.value;
  },
}));
vi.mock("@/components/reset-password-form", () => ({
  ResetPasswordForm: mocks.form,
}));

import ResetPasswordPage from "./page";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.emailEnabled.value = true;
});

async function render(params: Record<string, string> = {}) {
  return renderToStaticMarkup(
    await ResetPasswordPage({ searchParams: Promise.resolve(params) }),
  );
}

describe("ResetPasswordPage", () => {
  it("renders the form with the token and safe next path", async () => {
    const html = await render({ token: "token-1", next: "/wardrobe?tab=all" });

    expect(html).toContain("Choose a new password");
    expect(mocks.form.mock.calls[0]?.[0]).toEqual({
      token: "token-1",
      next: "/wardrobe?tab=all",
    });
  });

  it("explains a missing or expired link", async () => {
    const html = await render({ error: "INVALID_TOKEN", next: "/forecast" });

    expect(html).toContain("That link did not work");
    expect(mocks.form).not.toHaveBeenCalled();
  });

  it("explains when email delivery is off", async () => {
    mocks.emailEnabled.value = false;

    const html = await render({ token: "token-1" });

    expect(html).toContain("Password reset is not available yet");
    expect(mocks.form).not.toHaveBeenCalled();
  });
});
