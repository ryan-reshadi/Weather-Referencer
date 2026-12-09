import { describe, expect, it } from "vitest";
import { passwordResetEmail, verificationEmail } from "./templates";

const VERIFY_URL =
  "https://weather.test/api/auth/verify-email?token=abc&callbackURL=%2Fverify-email";
const RESET_URL =
  "https://weather.test/api/auth/reset-password/token-123?callbackURL=%2Freset-password";

describe("verificationEmail", () => {
  it("carries the link, the greeting, and the one-hour warning", () => {
    const message = verificationEmail({ name: "Ada", url: VERIFY_URL });

    expect(message.subject).toBe("Verify your email for Weather Referencer");
    expect(message.text).toContain("Hi Ada,");
    expect(message.text).toContain(VERIFY_URL);
    expect(message.text).toContain("one hour");
    expect(message.html).toContain(
      `href="${VERIFY_URL.replaceAll("&", "&amp;")}"`,
    );
  });

  it("escapes a display name and the URL in the HTML part", () => {
    const message = verificationEmail({
      name: '<script>"x"</script>',
      url: "https://weather.test/?a=1&b=2",
    });

    expect(message.html).not.toContain("<script>");
    expect(message.html).toContain("&lt;script&gt;");
    expect(message.html).toContain("a=1&amp;b=2");
  });

  it("falls back to a neutral greeting", () => {
    expect(verificationEmail({ name: "  ", url: VERIFY_URL }).text).toContain(
      "Hi there,",
    );
    expect(verificationEmail({ url: VERIFY_URL }).text).toContain("Hi there,");
  });
});

describe("passwordResetEmail", () => {
  it("carries the reset link and the warning not to share it", () => {
    const message = passwordResetEmail({ name: "Grace", url: RESET_URL });

    expect(message.subject).toBe("Reset your Weather Referencer password");
    expect(message.text).toContain("Hi Grace,");
    expect(message.text).toContain(RESET_URL);
    expect(message.text).toContain("Your password stays the same.");
    expect(message.html).toContain("Reset password");
  });
});
