import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const fetchMock = vi.fn();

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("EMAIL_FROM", "");
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function load() {
  vi.resetModules();
  return import("./send");
}

const MESSAGE = {
  subject: "Verify your email",
  text: "Open the link",
  html: "<p>Open the link</p>",
};

describe("mail configuration", () => {
  it("stays off until both settings are present", async () => {
    expect((await load()).mailConfigured).toBe(false);

    vi.stubEnv("RESEND_API_KEY", "re_test");
    expect((await load()).mailConfigured).toBe(false);

    vi.stubEnv("EMAIL_FROM", "no-reply@weather.test");
    expect((await load()).mailConfigured).toBe(true);
  });

  it("refuses to send without a configuration", async () => {
    const { sendEmail } = await load();

    await expect(sendEmail({ to: "a@b.co", message: MESSAGE })).rejects.toThrow(
      "Email is not configured.",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("sendEmail", () => {
  beforeEach(() => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", "Weather <no-reply@weather.test>");
  });

  it("posts the message to Resend with the server key", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 200 }));
    const { sendEmail } = await load();

    await sendEmail({ to: "owner@example.com", message: MESSAGE });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];

    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      Authorization: "Bearer re_test",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(init.body))).toEqual({
      from: "Weather <no-reply@weather.test>",
      to: "owner@example.com",
      subject: "Verify your email",
      text: "Open the link",
      html: "<p>Open the link</p>",
    });
  });

  it("reports a rejection by status only", async () => {
    fetchMock.mockResolvedValue(
      new Response("owner@example.com is not allowed", { status: 422 }),
    );
    const { sendEmail } = await load();

    const error = await sendEmail({
      to: "owner@example.com",
      message: MESSAGE,
    }).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe(
      "The email service rejected the message (422).",
    );
    expect((error as Error).message).not.toContain("owner@example.com");
  });
});
