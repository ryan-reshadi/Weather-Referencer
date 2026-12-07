import { describe, expect, it } from "vitest";
import { oauthErrorMessage } from "./oauth-errors";

describe("oauthErrorMessage", () => {
  it("stays silent when there is no error code", () => {
    expect(oauthErrorMessage()).toBeNull();
    expect(oauthErrorMessage(null)).toBeNull();
    expect(oauthErrorMessage("")).toBeNull();
  });

  it("explains the expired-link and cancelled outcomes", () => {
    expect(oauthErrorMessage("state_mismatch")).toContain("expired");
    expect(oauthErrorMessage("access_denied")).toContain("cancelled");
  });

  it("explains an existing password account that blocked the sign-in", () => {
    expect(oauthErrorMessage("account_not_linked")).toBe(
      "An account with this email already exists but is not connected to Google. Sign in with your password to reach it.",
    );
  });

  it("falls back to an actionable sentence for an unknown code", () => {
    expect(oauthErrorMessage("something_new")).toBe(
      "Sign-in with Google did not complete. Try again, or use your email and password.",
    );
  });
});
