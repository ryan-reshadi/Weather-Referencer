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
  pathname: vi.fn(() => "/forecast"),
  push: vi.fn(),
  refresh: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: mocks.pathname,
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}));
vi.mock("@/lib/auth-client", () => ({
  authClient: { signOut: mocks.signOut },
}));

import type { SavedLocation } from "@/lib/saved-locations";
import { AccountMenu } from "./account-menu";

const USER = { name: "Ada Lovelace", email: "ada@example.com" };

const SAVED: SavedLocation[] = [
  {
    id: "place-1",
    label: "Brooklyn, New York, US",
    latitude: 40.6501,
    longitude: -73.9496,
  },
  {
    id: "place-2",
    label: "London, England, GB",
    latitude: 51.5074,
    longitude: -0.1278,
  },
];

function renderMenu(savedLocations: SavedLocation[] = SAVED) {
  return render(createElement(AccountMenu, { user: USER, savedLocations }));
}

function trigger() {
  return screen.getByRole("button", {
    name: "Account menu for Ada Lovelace",
  });
}

function openMenu() {
  const button = trigger();
  fireEvent.click(button);
  return button;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.pathname.mockReturnValue("/forecast");
  mocks.signOut.mockResolvedValue({});
});

afterEach(cleanup);

describe("AccountMenu", () => {
  it("keeps the menu closed until the trigger is used", () => {
    renderMenu();

    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("lists the account, destinations and log out", () => {
    renderMenu();
    openMenu();

    expect(screen.getByText("ada@example.com")).toBeTruthy();
    expect(
      screen.getByRole("menuitem", { name: "Profile" }).getAttribute("href"),
    ).toBe("/profile");
    expect(
      screen.getByRole("menuitem", { name: "Wardrobe" }).getAttribute("href"),
    ).toBe("/wardrobe");
    expect(
      screen.getByRole("menuitem", { name: "Settings" }).getAttribute("href"),
    ).toBe("/settings");
    expect(screen.getByRole("menuitem", { name: "Log out" })).toBeTruthy();
    expect(
      screen.getAllByRole("menuitem").map((item) => item.textContent?.trim()),
    ).toEqual([
      "Profile",
      "Wardrobe",
      "Settings",
      "Brooklyn, New York, US",
      "London, England, GB",
      "Manage saved locations",
      "Log out",
    ]);
  });

  it("links every saved place to its forecast", () => {
    renderMenu();
    openMenu();

    expect(
      screen
        .getByRole("menuitem", { name: "Brooklyn, New York, US" })
        .getAttribute("href"),
    ).toBe(
      "/forecast?lat=40.6501&lon=-73.9496&label=Brooklyn%2C+New+York%2C+US",
    );
    expect(
      screen
        .getByRole("menuitem", { name: "Manage saved locations" })
        .getAttribute("href"),
    ).toBe("/settings#saved-locations");
  });

  it("offers only the five most recent saved places", () => {
    renderMenu(
      Array.from({ length: 7 }, (_, index) => ({
        id: `place-${index}`,
        label: `Place ${index}`,
        latitude: index,
        longitude: index,
      })),
    );
    openMenu();

    expect(
      screen.getAllByRole("menuitem").map((item) => item.textContent?.trim()),
    ).toEqual([
      "Profile",
      "Wardrobe",
      "Settings",
      "Place 0",
      "Place 1",
      "Place 2",
      "Place 3",
      "Place 4",
      "Manage saved locations",
      "Log out",
    ]);
  });

  it("says how to save a place when none are stored", () => {
    renderMenu([]);
    openMenu();

    const empty = screen.getByText(
      "No saved places yet — open a forecast and choose Save this place.",
    );
    expect(empty).toBeTruthy();
    expect(screen.getByRole("menu").getAttribute("aria-describedby")).toBe(
      empty.getAttribute("id"),
    );
    expect(
      screen.getByRole("menuitem", { name: "Manage saved locations" }),
    ).toBeTruthy();
  });

  it("describes the menu only while the saved list is empty", () => {
    renderMenu();
    openMenu();

    expect(screen.getByRole("menu").getAttribute("aria-describedby")).toBeNull();
  });

  it("marks the wardrobe destination for nested wardrobe paths", () => {
    mocks.pathname.mockReturnValue("/wardrobe/archive");
    renderMenu();
    openMenu();

    expect(
      screen
        .getByRole("menuitem", { name: "Wardrobe" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(
      screen.getByRole("menuitem", { name: "Profile" }).getAttribute("aria-current"),
    ).toBeNull();
  });

  it("signs out and returns to the home page", async () => {
    renderMenu();
    openMenu();

    fireEvent.click(screen.getByRole("menuitem", { name: "Log out" }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/"));
    expect(mocks.signOut).toHaveBeenCalled();
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("disables log out while the request is in flight", async () => {
    let finish: (value: unknown) => void = () => {};
    mocks.signOut.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderMenu();
    openMenu();
    const button = screen.getByRole("menuitem", {
      name: "Log out",
    }) as HTMLButtonElement;

    button.focus();
    fireEvent.click(button);

    await waitFor(() =>
      expect(button.getAttribute("aria-disabled")).toBe("true"),
    );
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(screen.getByRole("menu")).toBeTruthy();
    expect(screen.getByText("Signing out…")).toBeTruthy();
    expect(document.activeElement).toBe(button);

    finish({});
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/"));
  });

  it("closes on Escape and returns focus to the trigger", () => {
    renderMenu();
    const button = openMenu();

    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });

    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("closes when a pointer goes outside the menu", () => {
    renderMenu();
    openMenu();

    fireEvent.pointerDown(document.body);

    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("opens from the keyboard with focus on the first item", () => {
    renderMenu();

    fireEvent.keyDown(trigger(), { key: "Enter" });

    expect(document.activeElement).toBe(
      screen.getByRole("menuitem", { name: "Profile" }),
    );
  });

  it("activates a menu item with Space", () => {
    renderMenu();
    openMenu();
    const profile = screen.getByRole("menuitem", { name: "Profile" });
    const click = vi.spyOn(profile, "click").mockImplementation(() => {});

    profile.focus();
    fireEvent.keyDown(profile, { key: " " });

    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });

  it("closes when focus leaves the menu", () => {
    renderMenu();
    const button = openMenu();

    fireEvent.focusOut(button, { relatedTarget: document.body });

    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("moves through the menu with the keyboard", () => {
    renderMenu();

    fireEvent.keyDown(trigger(), { key: "ArrowDown" });

    const profile = screen.getByRole("menuitem", { name: "Profile" });
    const wardrobe = screen.getByRole("menuitem", { name: "Wardrobe" });
    const settings = screen.getByRole("menuitem", { name: "Settings" });
    const logout = screen.getByRole("menuitem", { name: "Log out" });

    expect(document.activeElement).toBe(profile);

    fireEvent.keyDown(profile, { key: "ArrowDown" });
    expect(document.activeElement).toBe(wardrobe);

    fireEvent.keyDown(wardrobe, { key: "ArrowDown" });
    expect(document.activeElement).toBe(settings);

    fireEvent.keyDown(settings, { key: "End" });
    expect(document.activeElement).toBe(logout);

    fireEvent.keyDown(logout, { key: "ArrowDown" });
    expect(document.activeElement).toBe(profile);

    fireEvent.keyDown(profile, { key: "ArrowUp" });
    expect(document.activeElement).toBe(logout);

    fireEvent.keyDown(logout, { key: "Home" });
    expect(document.activeElement).toBe(profile);
  });
});
