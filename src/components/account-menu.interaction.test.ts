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

import { AccountMenu } from "./account-menu";

const USER = { name: "Ada Lovelace", email: "ada@example.com" };

function renderMenu() {
  return render(createElement(AccountMenu, { user: USER }));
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

  it("lists the account, profile, settings and log out", () => {
    renderMenu();
    openMenu();

    expect(screen.getByText("ada@example.com")).toBeTruthy();
    expect(
      screen.getByRole("menuitem", { name: "Profile" }).getAttribute("href"),
    ).toBe("/profile");
    expect(
      screen.getByRole("menuitem", { name: "Settings" }).getAttribute("href"),
    ).toBe("/settings");
    expect(screen.getByRole("menuitem", { name: "Log out" })).toBeTruthy();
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
    const settings = screen.getByRole("menuitem", { name: "Settings" });
    const logout = screen.getByRole("menuitem", { name: "Log out" });

    expect(document.activeElement).toBe(profile);

    fireEvent.keyDown(profile, { key: "ArrowDown" });
    expect(document.activeElement).toBe(settings);

    fireEvent.keyDown(settings, { key: "End" });
    expect(document.activeElement).toBe(logout);

    fireEvent.keyDown(logout, { key: "ArrowDown" });
    expect(document.activeElement).toBe(profile);

    fireEvent.keyDown(profile, { key: "ArrowUp" });
    expect(document.activeElement).toBe(logout);
  });
});
