// @vitest-environment jsdom
import { createElement } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  deleteSavedLocation: vi.fn(),
}));

vi.mock("@/lib/actions/saved-locations", () => ({
  deleteSavedLocation: mocks.deleteSavedLocation,
}));

import type { SavedLocation } from "@/lib/saved-locations";
import { SavedLocationsList } from "./saved-locations-list";

const BROOKLYN: SavedLocation = {
  id: "place-1",
  label: "Brooklyn, New York, US",
  latitude: 40.6501,
  longitude: -73.9496,
};

const LONDON: SavedLocation = {
  id: "place-2",
  label: "London, England, GB",
  latitude: 51.5074,
  longitude: -0.1278,
};

function renderList(locations: SavedLocation[] = [BROOKLYN, LONDON]) {
  return render(createElement(SavedLocationsList, { locations }));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.deleteSavedLocation.mockResolvedValue({ ok: true });
});

afterEach(cleanup);

describe("SavedLocationsList", () => {
  it("links every place to its forecast", () => {
    renderList();

    const links = screen.getAllByRole("link", { name: "Open" });

    expect(links).toHaveLength(2);
    expect(links[0]?.getAttribute("href")).toBe(
      "/forecast?lat=40.6501&lon=-73.9496&label=Brooklyn%2C+New+York%2C+US",
    );
    expect(links[1]?.getAttribute("href")).toBe(
      "/forecast?lat=51.5074&lon=-0.1278&label=London%2C+England%2C+GB",
    );
  });

  it("removes the place it names", async () => {
    renderList();

    fireEvent.click(
      screen.getByRole("button", { name: "Remove Brooklyn, New York, US" }),
    );

    await waitFor(() =>
      expect(mocks.deleteSavedLocation).toHaveBeenCalledWith("place-1"),
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps a place on screen when it cannot be removed", async () => {
    mocks.deleteSavedLocation.mockResolvedValue({
      ok: false,
      message: "That saved place could not be found.",
    });
    renderList();

    fireEvent.click(
      screen.getByRole("button", { name: "Remove Brooklyn, New York, US" }),
    );

    expect(
      await screen.findByText("That saved place could not be found."),
    ).toBeTruthy();
    expect(screen.getByText("Brooklyn, New York, US")).toBeTruthy();
  });

  it("reports an unexpected removal failure", async () => {
    mocks.deleteSavedLocation.mockRejectedValueOnce(new Error("offline"));
    renderList();

    fireEvent.click(
      screen.getByRole("button", { name: "Remove London, England, GB" }),
    );

    expect(
      await screen.findByText("That place could not be removed. Try again."),
    ).toBeTruthy();
  });

  it("renders no rows when the list is empty", () => {
    renderList([]);

    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
