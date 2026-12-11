// @vitest-environment jsdom
import { createElement, StrictMode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClothingItem: vi.fn(),
  updateClothingItem: vi.fn(),
  deleteClothingItem: vi.fn(),
  preparePhoto: vi.fn(),
  requestGarmentDraft: vi.fn(),
}));

vi.mock("@/lib/actions/clothing", () => ({
  createClothingItem: mocks.createClothingItem,
  updateClothingItem: mocks.updateClothingItem,
  deleteClothingItem: mocks.deleteClothingItem,
}));

// The photo seams are mocked, so these tests never decode an image or hit the network.
vi.mock("@/lib/vision/photo-client", () => ({
  preparePhoto: mocks.preparePhoto,
  requestGarmentDraft: mocks.requestGarmentDraft,
  PHOTO_UNREADABLE: "We couldn't read that photo. Add this piece by hand.",
  PHOTO_RETRY: "We couldn't reach the photo reader. Add this piece by hand.",
}));

import type { ClothingItem } from "@/lib/clothing";
import { ClothingFormDialog } from "./clothing-form-dialog";

const sweater: ClothingItem = {
  id: "c5f4b8d0-9b8a-4b5e-8f0c-3a6b9c2d1e4f",
  name: "Wool sweater",
  type: "sweater",
  category: "top",
  color: null,
  formality: null,
  descriptors: ["wool", "chunky knit"],
  description: "Chunky knit for cold mornings.",
};

function renderDialog({
  item = null,
  onClose = vi.fn(),
}: { item?: ClothingItem | null; onClose?: () => void } = {}) {
  return render(createElement(ClothingFormDialog, { item, onClose }));
}

function submit() {
  const form = document.querySelector("form");
  if (!form) throw new Error("form not rendered");
  fireEvent.submit(form);
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    // Browsers throw when a dialog that is already open is shown again.
    if (this.open) throw new DOMException("already open", "InvalidStateError");
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
});

beforeEach(() => {
  mocks.createClothingItem.mockResolvedValue({ ok: true, itemId: "new" });
  mocks.updateClothingItem.mockResolvedValue({ ok: true, itemId: sweater.id });
  mocks.preparePhoto.mockResolvedValue({
    image: "aGVsbG8=",
    mimeType: "image/jpeg",
  });
  mocks.requestGarmentDraft.mockResolvedValue({
    ok: true,
    draft: {
      name: "Olive rain shell",
      type: "rain-shell",
      color: "olive",
      formality: "casual",
      descriptors: ["waterproof", "windproof"],
      description: "Packable shell with taped seams.",
    },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ClothingFormDialog create mode", () => {
  it("starts as a new piece with the type's category already chosen", () => {
    renderDialog();

    expect(screen.getByText("New wardrobe item")).toBeTruthy();
    expect(screen.getByLabelText("Name")).toBeTruthy();
    expect(screen.getByText(/This type is filed under/)).toBeTruthy();
    expect(screen.getByText("Tops")).toBeTruthy();
    expect(screen.queryByLabelText("Category")).toBeNull();
    expect(screen.getByText("Add to wardrobe")).toBeTruthy();
  });

  it("offers a colour and a formality, both optional", () => {
    renderDialog();
    const color = screen.getByLabelText("Colour") as HTMLSelectElement;
    const formality = screen.getByLabelText("Formality") as HTMLSelectElement;

    expect(color.value).toBe("");
    expect(formality.value).toBe("");
    expect(
      (color.querySelector('option[value=""]') as HTMLOptionElement).textContent,
    ).toBe("Not set");
    expect(
      (formality.querySelector('option[value=""]') as HTMLOptionElement)
        .textContent,
    ).toBe("Not set");
  });

  it("shows the chosen colour in the swatch chip", () => {
    renderDialog();
    const chip = () => document.querySelector("[data-swatch]");

    expect(chip()?.getAttribute("data-swatch")).toBe("none");

    fireEvent.change(screen.getByLabelText("Colour"), {
      target: { value: "navy" },
    });

    expect(chip()?.getAttribute("data-swatch")).toBe("navy");
  });

  it("sends the chosen style values", async () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Olive tee" },
    });
    fireEvent.change(screen.getByLabelText("Colour"), {
      target: { value: "olive" },
    });
    fireEvent.change(screen.getByLabelText("Formality"), {
      target: { value: "casual" },
    });
    submit();

    await waitFor(() => {
      expect(mocks.createClothingItem).toHaveBeenCalled();
    });

    const form = mocks.createClothingItem.mock.calls[0][1] as FormData;
    expect(form.get("color")).toBe("olive");
    expect(form.get("formality")).toBe("casual");
  });

  it("asks for a category when the type is other", () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText("Type"), {
      target: { value: "other" },
    });

    expect(screen.getByLabelText("Category")).toBeTruthy();
    expect(screen.queryByText(/This type is filed under/)).toBeNull();
  });

  it("files a known type under its own category", () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText("Type"), {
      target: { value: "jeans" },
    });

    expect(screen.getByText(/This type is filed under/)).toBeTruthy();
    expect(screen.getByText("Bottoms")).toBeTruthy();
    expect(screen.queryByLabelText("Category")).toBeNull();
  });

  it("lets an other item choose its category", () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText("Type"), {
      target: { value: "other" },
    });
    const category = screen.getByLabelText("Category") as HTMLSelectElement;
    fireEvent.change(category, { target: { value: "bottom" } });

    expect(category.value).toBe("bottom");
  });

  it("toggles a preset descriptor on and off", () => {
    const { container } = renderDialog();
    const wool = screen.getByRole("button", { name: "wool" });

    fireEvent.click(wool);

    expect(wool.getAttribute("aria-pressed")).toBe("true");
    expect(
      Array.from(container.querySelectorAll('input[name="descriptors"]')).map(
        (input) => (input as HTMLInputElement).value,
      ),
    ).toEqual(["wool"]);

    fireEvent.click(wool);

    expect(wool.getAttribute("aria-pressed")).toBe("false");
    expect(container.querySelectorAll('input[name="descriptors"]')).toHaveLength(0);
  });

  it("stops at eight descriptors", () => {
    renderDialog();
    const presets = ["thin", "thick", "fuzzy", "fleece", "wool", "waterproof", "windproof", "warm"];

    for (const preset of presets) {
      fireEvent.click(screen.getByRole("button", { name: preset }));
    }
    fireEvent.click(screen.getByRole("button", { name: "breathable" }));

    expect(screen.getByRole("alert").textContent).toBe(
      "Use up to 8 descriptors.",
    );

    fireEvent.change(screen.getByLabelText("Custom descriptor"), {
      target: { value: "corduroy" },
    });
    fireEvent.click(screen.getByText("Add"));

    expect(screen.queryByText("corduroy")).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe(
      "Use up to 8 descriptors.",
    );
  });

  it("adds a custom tag and rejects duplicates and long tags", () => {
    renderDialog();
    const input = screen.getByLabelText("Custom descriptor");

    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.click(screen.getByText("Add"));
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.change(input, { target: { value: "Cotton Blend" } });
    fireEvent.click(screen.getByText("Add"));
    expect(screen.getByText("cotton blend")).toBeTruthy();

    fireEvent.change(input, { target: { value: "cotton blend" } });
    fireEvent.click(screen.getByText("Add"));
    expect(screen.getByRole("alert").textContent).toBe(
      "That descriptor is already selected.",
    );

    fireEvent.change(input, { target: { value: "x".repeat(25) } });
    fireEvent.click(screen.getByText("Add"));
    expect(screen.getByRole("alert").textContent).toBe(
      "Keep custom tags under 24 characters.",
    );
  });

  it("adds a custom tag with the Enter key only", () => {
    renderDialog();
    const input = screen.getByLabelText("Custom descriptor");

    fireEvent.change(input, { target: { value: "linen" } });
    fireEvent.keyDown(input, { key: "a" });
    expect(screen.queryByText("linen")).toBeNull();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText("linen")).toBeTruthy();
  });

  it("keeps the typed description", () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText(/Description/), {
      target: { value: "Lightweight cotton that dries quickly." },
    });

    expect(
      (screen.getByLabelText(/Description/) as HTMLTextAreaElement).value,
    ).toBe("Lightweight cotton that dries quickly.");
  });
});

describe("ClothingFormDialog validation", () => {
  it("shows the field messages the form action returns", async () => {
    mocks.createClothingItem.mockResolvedValueOnce({
      ok: false,
      message: "Check the highlighted fields.",
      fieldErrors: {
        name: "Give the item a name.",
        type: "Choose a clothing type.",
        descriptors: "Use up to 8 descriptors.",
        description: "Keep the description under 500 characters.",
      },
    });
    renderDialog();

    submit();

    await waitFor(() => {
      expect(screen.getByText("Give the item a name.")).toBeTruthy();
    });
    expect(screen.getByText("Check the highlighted fields.")).toBeTruthy();
    expect(screen.getByText("Keep the description under 500 characters.")).toBeTruthy();
    expect(screen.getByLabelText("Name").getAttribute("aria-invalid")).toBe(
      "true",
    );
  });

  it("shows the style field messages the action returns", async () => {
    mocks.createClothingItem.mockResolvedValueOnce({
      ok: false,
      fieldErrors: { color: "bad", formality: "bad" },
    });
    renderDialog();

    submit();

    await waitFor(() => {
      expect(screen.getByText("Choose a colour from the list.")).toBeTruthy();
    });
    expect(screen.getByText("Choose a formality from the list.")).toBeTruthy();
    expect(screen.getByLabelText("Colour").getAttribute("aria-invalid")).toBe(
      "true",
    );
  });

  it("shows the category message for an other item", async () => {
    mocks.createClothingItem.mockResolvedValueOnce({
      ok: false,
      fieldErrors: { category: "Choose a category for this item." },
    });
    renderDialog();

    fireEvent.change(screen.getByLabelText("Type"), {
      target: { value: "other" },
    });
    submit();

    await waitFor(() => {
      expect(
        screen.getByText("Choose a category for this item."),
      ).toBeTruthy();
    });
  });

  it("closes once the piece is saved", async () => {
    const onClose = vi.fn();
    renderDialog({ onClose });

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Rain shell" },
    });
    submit();

    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
    expect(mocks.createClothingItem).toHaveBeenCalled();
  });
});

describe("ClothingFormDialog edit mode", () => {
  it("prefills the piece and saves changes through the update action", async () => {
    renderDialog({ item: sweater });

    expect(screen.getByText("Update this piece")).toBeTruthy();
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe(
      "Wool sweater",
    );
    expect(screen.getByText("chunky knit")).toBeTruthy();
    expect(screen.getByText("Save changes")).toBeTruthy();

    submit();

    await waitFor(() => {
      expect(mocks.updateClothingItem).toHaveBeenCalled();
    });
    expect(mocks.createClothingItem).not.toHaveBeenCalled();
  });

  it("prefills the style selects", () => {
    renderDialog({ item: { ...sweater, color: "olive", formality: "smart" } });

    expect((screen.getByLabelText("Colour") as HTMLSelectElement).value).toBe(
      "olive",
    );
    expect(
      (screen.getByLabelText("Formality") as HTMLSelectElement).value,
    ).toBe("smart");
  });

  it("removes a custom tag when it is clicked", () => {
    renderDialog({ item: sweater });

    fireEvent.click(screen.getByText("chunky knit"));

    expect(screen.queryByText("chunky knit")).toBeNull();
  });
});

describe("ClothingFormDialog mounting", () => {
  it("opens once even when effects run twice", () => {
    render(
      createElement(
        StrictMode,
        null,
        createElement(ClothingFormDialog, { item: null, onClose: vi.fn() }),
      ),
    );

    expect(screen.getByText("Add a piece")).toBeTruthy();
    expect((document.querySelector("dialog") as HTMLDialogElement).open).toBe(
      true,
    );
  });
});

describe("ClothingFormDialog closing", () => {
  it("closes from the close button, cancel, backdrop, and Escape", () => {
    const onClose = vi.fn();
    const { container } = renderDialog({ onClose });
    const dialog = container.querySelector("dialog");
    if (!dialog) throw new Error("dialog not rendered");

    fireEvent.click(screen.getByLabelText("Close dialog"));
    fireEvent.click(screen.getByText("Cancel"));

    fireEvent.click(dialog);
    const cancel = new Event("cancel", { bubbles: false, cancelable: true });
    dialog.dispatchEvent(cancel);

    expect(onClose).toHaveBeenCalledTimes(4);
    expect(cancel.defaultPrevented).toBe(true);
  });
});

describe("ClothingFormDialog photo capture", () => {
  function upload(file = new File(["photo"], "shirt.jpg", { type: "image/jpeg" })) {
    const input = document.querySelector("#item-photo") as HTMLInputElement;
    if (!input) throw new Error("photo input not rendered");
    fireEvent.change(input, { target: { files: [file] } });
  }

  it("offers a photo only when adding a new piece", () => {
    renderDialog();
    expect(screen.getByText("Use a photo")).toBeTruthy();

    cleanup();
    renderDialog({ item: sweater });
    expect(screen.queryByText("Use a photo")).toBeNull();
  });

  it("fills the form from the draft and leaves it editable", async () => {
    renderDialog();

    upload();

    await waitFor(() => {
      expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe(
        "Olive rain shell",
      );
    });
    expect((screen.getByLabelText("Type") as HTMLSelectElement).value).toBe(
      "rain-shell",
    );
    expect(
      screen.getByRole("button", { name: "waterproof" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      (screen.getByLabelText(/Description/) as HTMLTextAreaElement).value,
    ).toBe("Packable shell with taped seams.");
    expect((screen.getByLabelText("Colour") as HTMLSelectElement).value).toBe(
      "olive",
    );
    expect(
      (screen.getByLabelText("Formality") as HTMLSelectElement).value,
    ).toBe("casual");
    expect(screen.getByText("Outerwear")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("clears a stale formality when the photo has none", async () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText("Formality"), {
      target: { value: "dressy" },
    });
    mocks.requestGarmentDraft.mockResolvedValueOnce({
      ok: true,
      draft: {
        name: "Olive tee",
        type: "t-shirt",
        color: "olive",
        formality: null,
        descriptors: ["thin"],
        description: "Plain cotton tee.",
      },
    });

    upload();

    await waitFor(() => {
      expect((screen.getByLabelText("Colour") as HTMLSelectElement).value).toBe(
        "olive",
      );
    });
    expect(
      (screen.getByLabelText("Formality") as HTMLSelectElement).value,
    ).toBe("");
  });

  it("flags a draft that came back without any descriptors", async () => {
    mocks.requestGarmentDraft.mockResolvedValueOnce({
      ok: true,
      draft: {
        name: "Dark trench coat",
        type: "coat",
        color: null,
        formality: null,
        descriptors: [],
        description: "Dark twill, hard to judge from this angle.",
      },
    });
    renderDialog();

    upload();

    const notice = await screen.findByRole("status");
    expect(notice.textContent).toContain("Add the descriptors you know");

    fireEvent.click(screen.getByRole("button", { name: "thick" }));

    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows the reader's message and keeps the form usable", async () => {
    mocks.requestGarmentDraft.mockResolvedValueOnce({
      ok: false,
      error:
        "Too many photo reads for today. Add this piece by hand, or try again tomorrow.",
    });
    renderDialog();

    upload();

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "Too many photo reads for today. Add this piece by hand, or try again tomorrow.",
      );
    });
    expect(screen.getByText("Use a photo")).toBeTruthy();
    expect(
      (screen.getByLabelText("Name") as HTMLInputElement).disabled,
    ).toBe(false);
    expect(screen.getByText("Add to wardrobe")).toBeTruthy();
  });

  it("explains a photo the browser cannot decode", async () => {
    mocks.preparePhoto.mockRejectedValueOnce(new Error("decode failed"));
    renderDialog();

    upload(new File(["photo"], "shirt.heic", { type: "image/heic" }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "We couldn't read that photo. Add this piece by hand.",
      );
    });
  });

  it("says it is reading while the photo is in flight", async () => {
    let settle!: (value: unknown) => void;
    mocks.requestGarmentDraft.mockReturnValueOnce(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );
    renderDialog();

    upload();

    expect(await screen.findByText("Reading the garment…")).toBeTruthy();

    settle({ ok: false, error: "No clear garment in that photo." });

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "No clear garment in that photo.",
      );
    });
    expect(screen.getByText("Use a photo")).toBeTruthy();
  });

  it("does not let a photo overwrite a piece being edited", () => {
    renderDialog({ item: sweater });

    expect(
      (screen.getByLabelText("Name") as HTMLInputElement).value,
    ).toBe("Wool sweater");
    expect(document.querySelector("#item-photo")).toBeNull();
  });
});
