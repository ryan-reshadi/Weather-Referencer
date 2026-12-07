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
  saveLocation: vi.fn(),
}));

vi.mock("@/lib/actions/saved-locations", () => ({
  saveLocation: mocks.saveLocation,
}));

import { SaveLocationButton } from "./save-location-button";

function renderButton(alreadySaved = false) {
  return render(
    createElement(SaveLocationButton, {
      latitude: 40.6501,
      longitude: -73.9496,
      label: "Brooklyn, New York, US",
      alreadySaved,
    }),
  );
}

function submitButton() {
  return screen.getByRole("button", { name: /Save this place|Saving…|Saved/ });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.saveLocation.mockResolvedValue({
    ok: true,
    message: "Saved to your places.",
  });
});

afterEach(cleanup);

describe("SaveLocationButton", () => {
  it("offers to save an unsaved place with its coordinates", () => {
    const { container } = renderButton();

    expect(submitButton().textContent).toContain("Save this place");
    expect(submitButton().hasAttribute("disabled")).toBe(false);
    expect(
      container.querySelector<HTMLInputElement>('input[name="lat"]')?.value,
    ).toBe("40.6501");
    expect(
      container.querySelector<HTMLInputElement>('input[name="lon"]')?.value,
    ).toBe("-73.9496");
    expect(
      container.querySelector<HTMLInputElement>('input[name="label"]')?.value,
    ).toBe("Brooklyn, New York, US");
  });

  it("starts saved when the place is already stored", () => {
    renderButton(true);

    expect(submitButton().textContent).toContain("Saved");
    expect(submitButton().hasAttribute("disabled")).toBe(true);
    expect(mocks.saveLocation).not.toHaveBeenCalled();
  });

  it("marks the place saved after the action succeeds", async () => {
    renderButton();

    fireEvent.submit(submitButton().closest("form")!);

    await waitFor(() =>
      expect(submitButton().textContent).toContain("Saved"),
    );
    expect(mocks.saveLocation).toHaveBeenCalledTimes(1);
    const formData = mocks.saveLocation.mock.calls[0]?.[1] as FormData;

    expect(formData.get("lat")).toBe("40.6501");
    expect(formData.get("label")).toBe("Brooklyn, New York, US");
  });

  it("keeps the offer on screen when the list is full", async () => {
    mocks.saveLocation.mockResolvedValue({
      ok: false,
      message: "You can save up to 12 places. Remove one to add another.",
    });
    renderButton();

    fireEvent.submit(submitButton().closest("form")!);

    expect(
      await screen.findByText(
        "You can save up to 12 places. Remove one to add another.",
      ),
    ).toBeTruthy();
    expect(submitButton().textContent).toContain("Save this place");
    expect(submitButton().hasAttribute("disabled")).toBe(false);
  });
});
