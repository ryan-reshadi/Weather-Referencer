import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  emailEnabled: { value: true },
  form: vi.fn<(props: { next: string }) => string>(() => "forgot-form"),
}));

vi.mock("@/lib/auth", () => ({
  get emailEnabled() {
    return mocks.emailEnabled.value;
  },
}));
vi.mock("@/components/forgot-password-form", () => ({
  ForgotPasswordForm: mocks.form,
}));

import ForgotPasswordPage from "./page";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.emailEnabled.value = true;
});

async function render(params: Record<string, string> = {}) {
  return renderToStaticMarkup(
    await ForgotPasswordPage({ searchParams: Promise.resolve(params) }),
  );
}

describe("ForgotPasswordPage", () => {
  it("renders the form with the safe next path", async () => {
    const html = await render({ next: "/wardrobe?tab=all" });

    expect(html).toContain("Reset your password");
    expect(mocks.form.mock.calls[0]?.[0]).toEqual({
      next: "/wardrobe?tab=all",
    });
  });

  it("rejects an external next path", async () => {
    await render({ next: "https://example.com" });

    expect(mocks.form.mock.calls[0]?.[0]).toEqual({ next: "/forecast" });
  });

  it("explains when email delivery is off", async () => {
    mocks.emailEnabled.value = false;

    const html = await render();

    expect(html).toContain("Password reset is not available yet");
    expect(mocks.form).not.toHaveBeenCalled();
  });
});
