// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: vi.fn() }),
  usePathname: () => "/forecast",
}));

import type { Location } from "@/lib/weather/types";
import { LocationSearch } from "./location-search";

const london: Location = {
  id: 1,
  name: "London",
  admin1: "England",
  country: "United Kingdom",
  countryCode: "GB",
  latitude: 51.5,
  longitude: -0.12,
};

const paris: Location = {
  id: 2,
  name: "Paris",
  country: "France",
  countryCode: "FR",
  latitude: 48.85,
  longitude: 2.35,
};

const fetchMock = vi.fn();

function jsonResponse(status: number, body: unknown) {
  return {
    status,
    json: () => Promise.resolve(body),
  } as unknown as Response;
}

function type(value: string) {
  fireEvent.change(screen.getByRole("combobox"), { target: { value } });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("LocationSearch search", () => {
  it("does not search for a single character", async () => {
    render(createElement(LocationSearch));

    type("l");
    await new Promise((resolve) => setTimeout(resolve, 320));

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lists the matches for a typed query", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { results: [london, paris] }),
    );
    render(createElement(LocationSearch));

    type("lon");

    const options = await screen.findAllByRole("option");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/locations?q=lon",
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(options).toHaveLength(2);
    expect(screen.getByText("London")).toBeTruthy();
    expect(screen.getByText("England, United Kingdom")).toBeTruthy();
  });

  it("says when nothing matched", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { results: [] }));
    render(createElement(LocationSearch));

    type("zzz");

    expect(
      await screen.findByText("No places matched that search."),
    ).toBeTruthy();
  });

  it.each([400, 404, 405, 500, 502])(
    "reports an unavailable search for a %i response",
    async (status) => {
      fetchMock.mockResolvedValueOnce(jsonResponse(status, null));
      render(createElement(LocationSearch));

      type("lon");

      expect(
        await screen.findByText("Location search is unavailable right now."),
      ).toBeTruthy();
    },
  );

  it("caps the field at the server's query limit", () => {
    render(createElement(LocationSearch));

    expect(
      screen.getByRole("combobox").getAttribute("maxlength"),
    ).toBe("80");
  });

  it("reports an unavailable search when an error body cannot be read", async () => {
    fetchMock.mockResolvedValueOnce({
      status: 500,
      json: () => Promise.reject(new Error("bad json")),
    } as unknown as Response);
    render(createElement(LocationSearch));

    type("lon");

    expect(
      await screen.findByText("Location search is unavailable right now."),
    ).toBeTruthy();
  });

  it("ignores an abort while the response body is being read", async () => {
    let rejectBody: ((reason: unknown) => void) | null = null;
    fetchMock.mockImplementationOnce(
      () =>
        Promise.resolve({
          status: 200,
          json: () =>
            new Promise((_resolve, reject) => {
              rejectBody = reject;
            }),
        } as unknown as Response),
    );
    render(createElement(LocationSearch));

    type("lon");
    await vi.waitFor(() => expect(rejectBody).not.toBeNull());
    type("l");
    rejectBody!(new DOMException("aborted", "AbortError"));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(screen.queryByText("No places matched that search.")).toBeNull();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("reports a failed request", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    render(createElement(LocationSearch));

    type("lon");

    expect(
      await screen.findByText("Location search is unavailable right now."),
    ).toBeTruthy();
  });

  it("ignores an aborted request", async () => {
    fetchMock.mockRejectedValueOnce(new DOMException("aborted", "AbortError"));
    render(createElement(LocationSearch));

    type("lon");
    await new Promise((resolve) => setTimeout(resolve, 320));

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("reloads for an expired session instead of showing an error", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(401, null));
    render(createElement(LocationSearch));
    const input = screen.getByRole("combobox") as HTMLInputElement;

    type("lon");
    await new Promise((resolve) => setTimeout(resolve, 400));

    // jsdom cannot perform the full reload, so the visible contract is that the
    // expired session stays quiet: the branch must not fall through to the
    // "unavailable" message that a 401 would otherwise show.
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(input.value).toBe("lon");
  });

  it("explains a refused search as a limit instead of an outage", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(429, { error: "Too many location searches. Try again later." }),
    );
    render(createElement(LocationSearch));

    type("lon");

    expect(
      await screen.findByText("Too many location searches. Try again later."),
    ).toBeTruthy();
    expect(
      screen.queryByText("Location search is unavailable right now."),
    ).toBeNull();
  });

  it("treats an unreadable body as no matches", async () => {
    fetchMock.mockResolvedValueOnce({
      status: 200,
      json: () => Promise.reject(new Error("bad json")),
    });
    render(createElement(LocationSearch));

    type("lon");

    expect(
      await screen.findByText("No places matched that search."),
    ).toBeTruthy();
  });

  it("shows progress and then the number of matches", async () => {
    let finish: (value: Response) => void = () => {};
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    render(createElement(LocationSearch));

    type("lon");

    expect(await screen.findByText("Searching for places.")).toBeTruthy();

    finish(jsonResponse(200, { results: [london, paris] }));

    expect(await screen.findByText("2 places found.")).toBeTruthy();
  });

  it("names a single match in the singular", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { results: [london] }));
    render(createElement(LocationSearch));

    type("lon");

    expect(await screen.findByText("1 place found.")).toBeTruthy();
  });

  it("drops an in-flight request when the query changes", async () => {
    fetchMock.mockImplementationOnce(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
    );
    render(createElement(LocationSearch));

    type("lon");
    await new Promise((resolve) => setTimeout(resolve, 320));
    type("lonx");
    await new Promise((resolve) => setTimeout(resolve, 60));

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps what was typed when the label changes under it", () => {
    const { rerender } = render(
      createElement(LocationSearch, { initialLabel: "London, GB" }),
    );

    type("par");
    rerender(createElement(LocationSearch, { initialLabel: "Paris, FR" }));

    expect((screen.getByRole("combobox") as HTMLInputElement).value).toBe("par");
  });

  it("starts from the current label and keeps it in the field", () => {
    render(createElement(LocationSearch, { initialLabel: "London, England, GB" }));

    expect(
      (screen.getByRole("combobox") as HTMLInputElement).value,
    ).toBe("London, England, GB");
  });

  it("clears the field and its results", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { results: [london] }));
    render(createElement(LocationSearch));

    type("lon");
    await screen.findByRole("listbox");
    fireEvent.click(screen.getByLabelText("Clear location"));

    expect((screen.getByRole("combobox") as HTMLInputElement).value).toBe("");
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});

describe("LocationSearch selection", () => {
  it("navigates to the forecast for a clicked place", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { results: [london] }));
    render(createElement(LocationSearch));

    type("lon");
    fireEvent.click(await screen.findByText("London"));

    expect(mocks.push).toHaveBeenCalledWith(
      "/forecast?lat=51.5&lon=-0.12&label=London%2C+England%2C+GB",
    );
  });

  it("moves through the list with the arrow keys and picks with Enter", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { results: [london, paris] }),
    );
    render(createElement(LocationSearch));
    const input = screen.getByRole("combobox");

    type("lon");
    await screen.findAllByRole("option");

    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(
      screen.getByRole("option", { name: /London/ }).getAttribute("aria-selected"),
    ).toBe("true");

    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(
      screen.getByRole("option", { name: /Paris/ }).getAttribute("aria-selected"),
    ).toBe("true");

    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(
      screen.getByRole("option", { name: /London/ }).getAttribute("aria-selected"),
    ).toBe("true");

    fireEvent.keyDown(input, { key: "Enter" });

    expect(mocks.push).toHaveBeenCalledWith(
      "/forecast?lat=51.5&lon=-0.12&label=London%2C+England%2C+GB",
    );
  });

  it("reopens a closed list with the down arrow", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { results: [london] }));
    render(createElement(LocationSearch));
    const input = screen.getByRole("combobox");

    type("lon");
    await screen.findByRole("listbox");
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();

    fireEvent.keyDown(input, { key: "ArrowDown" });

    expect(screen.getByRole("listbox")).toBeTruthy();
  });

  it("ignores Enter before a result is highlighted", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { results: [london] }));
    render(createElement(LocationSearch));
    const input = screen.getByRole("combobox");

    type("lon");
    await screen.findByRole("listbox");
    fireEvent.keyDown(input, { key: "Enter" });

    expect(mocks.push).not.toHaveBeenCalled();
    expect(screen.getByRole("listbox")).toBeTruthy();
  });

  it("keeps the list open for a plain letter key", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { results: [london] }));
    render(createElement(LocationSearch));
    const input = screen.getByRole("combobox");

    type("lon");
    await screen.findByRole("listbox");
    fireEvent.keyDown(input, { key: "a" });

    expect(screen.getByRole("listbox")).toBeTruthy();
  });

  it("keeps the input focused when a result is pressed", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { results: [london] }));
    render(createElement(LocationSearch));

    type("lon");
    const option = await screen.findByRole("option", { name: /London/ });
    const press = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    option.dispatchEvent(press);

    expect(press.defaultPrevented).toBe(true);
    expect(screen.getByRole("listbox")).toBeTruthy();
  });

  it("closes the list with Escape", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { results: [london] }));
    render(createElement(LocationSearch));
    const input = screen.getByRole("combobox");

    type("lon");
    await screen.findByRole("listbox");

    fireEvent.keyDown(input, { key: "Escape" });

    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("selects the first result when the form is submitted", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { results: [paris] }));
    const { container } = render(createElement(LocationSearch));

    type("par");
    await screen.findByRole("listbox");
    fireEvent.submit(container.querySelector("form")!);

    expect(mocks.push).toHaveBeenCalledWith(
      "/forecast?lat=48.85&lon=2.35&label=Paris%2C+FR",
    );
  });

  it("does nothing when submitting without results", () => {
    const { container } = render(createElement(LocationSearch));

    fireEvent.submit(container.querySelector("form")!);

    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("reopens the list on focus only when there are fresh results", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { results: [london] }));
    render(createElement(LocationSearch));
    const input = screen.getByRole("combobox");

    fireEvent.focus(input);
    expect(screen.queryByRole("listbox")).toBeNull();

    type("lon");
    await screen.findByRole("listbox");
    fireEvent.keyDown(input, { key: "Escape" });
    fireEvent.focus(input);

    expect(screen.getByRole("listbox")).toBeTruthy();
  });

  it("closes the list when a pointer press lands outside", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { results: [london] }));
    render(createElement(LocationSearch));

    type("lon");
    await screen.findByRole("listbox");

    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("listbox")).toBeNull();

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { results: [london] }));
    type("lonx");
    await screen.findByRole("listbox");
    fireEvent.pointerDown(screen.getByRole("combobox"));
    expect(screen.getByRole("listbox")).toBeTruthy();
  });
});
