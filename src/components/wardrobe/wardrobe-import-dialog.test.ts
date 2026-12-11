// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClothingItems: vi.fn(),
  preparePhoto: vi.fn(),
  requestGarmentDraft: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}));

vi.mock("@/lib/actions/clothing", () => ({
  createClothingItems: mocks.createClothingItems,
}));

vi.mock("@/lib/vision/photo-client", () => ({
  preparePhoto: mocks.preparePhoto,
  requestGarmentDraft: mocks.requestGarmentDraft,
}));

import { WardrobeImportDialog } from "./wardrobe-import-dialog";

function photo(name: string, type = "image/jpeg") {
  return new File(["photo"], name, { type });
}

function draft(
  name: string,
  type = "t-shirt",
  color: string | null = null,
  formality: string | null = null,
) {
  return {
    ok: true,
    draft: {
      name,
      type,
      color,
      formality,
      descriptors: ["thin", "short sleeve"],
      description: "A plain piece from the photo.",
    },
  };
}

function renderDialog(onClose = vi.fn()) {
  return render(createElement(WardrobeImportDialog, { onClose }));
}

function pick(files: File[], field = "Choose a folder") {
  const input = screen.getByLabelText(field) as HTMLInputElement;
  fireEvent.change(input, { target: { files } });
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
});

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
  mocks.createClothingItems.mockResolvedValue({
    ok: true,
    added: 2,
    message: "Added 2 pieces to your wardrobe.",
  });
  mocks.preparePhoto.mockResolvedValue({
    image: "aGVsbG8=",
    mimeType: "image/jpeg",
  });
  mocks.requestGarmentDraft.mockResolvedValue(draft("Olive rain shell", "rain-shell"));
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("WardrobeImportDialog picking", () => {
  it("starts with a folder picker and a photo picker", () => {
    renderDialog();

    expect(screen.getByText("One screenshot or photo per piece")).toBeTruthy();
    expect(screen.getByLabelText("Choose a folder")).toBeTruthy();
    expect(screen.getByLabelText("Choose photos")).toBeTruthy();
    expect(screen.getByText(/Up to 20 photos at a time/)).toBeTruthy();
  });

  it("says when a folder holds no usable photos", () => {
    renderDialog();

    pick([photo("clip.gif", "image/gif"), photo("notes.txt", "text/plain")]);

    expect(
      screen.getByText(/No JPG, PNG, or WebP photos in that folder/),
    ).toBeTruthy();
    expect(mocks.preparePhoto).not.toHaveBeenCalled();
  });

  it("leaves non-photos out and says how many", async () => {
    renderDialog();

    pick([photo("shirt.jpg"), photo("clip.gif", "image/gif")]);

    expect(screen.getByText(/1 file was not a JPG, PNG, or WebP/)).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText("1 of 1 read")).toBeTruthy();
    });
  });

  it("closes from its close button", () => {
    const onClose = vi.fn();
    renderDialog(onClose);

    fireEvent.click(screen.getByLabelText("Close import"));

    expect(onClose).toHaveBeenCalled();
  });
});

describe("WardrobeImportDialog review", () => {
  it("reads each photo and opens the review on the first draft", async () => {
    mocks.requestGarmentDraft
      .mockResolvedValueOnce(draft("Olive rain shell", "rain-shell"))
      .mockResolvedValueOnce(draft("Navy coat", "coat"));

    renderDialog();
    pick([photo("shell.jpg"), photo("coat.jpg")]);

    await waitFor(() => {
      expect(screen.getByText("2 of 2 read")).toBeTruthy();
    });

    const name = screen.getByLabelText("Name") as HTMLInputElement;
    expect(name.value).toBe("Olive rain shell");
    expect((screen.getByLabelText("Type") as HTMLSelectElement).value).toBe(
      "rain-shell",
    );
    expect(
      screen.getByRole("button", { name: "thin" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getByText(/Filed under/)).toBeTruthy();
    expect(screen.getByText("Reads as")).toBeTruthy();
    // The cue repeats the preset on purpose: one is a tag, one is its read.
    expect(screen.getAllByText("lightweight").length).toBeGreaterThan(1);
  });

  it("lets a tag be added and checks a piece, then moves to the next", async () => {
    mocks.requestGarmentDraft
      .mockResolvedValueOnce(draft("Olive rain shell", "rain-shell"))
      .mockResolvedValueOnce(draft("Navy coat", "coat"));

    renderDialog();
    pick([photo("shell.jpg"), photo("coat.jpg")]);

    await waitFor(() => {
      expect(screen.getByText("2 of 2 read")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "waterproof" }));

    expect(
      screen
        .getByRole("button", { name: "waterproof" })
        .getAttribute("aria-pressed"),
    ).toBe("true");

    fireEvent.change(screen.getByLabelText("Custom tag"), {
      target: { value: "Corduroy" },
    });
    fireEvent.keyDown(screen.getByLabelText("Custom tag"), { key: "Enter" });

    expect(screen.getByText("corduroy")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Looks right" }));

    expect(screen.getByText("1 of 2 checked. Fix any tag first.")).toBeTruthy();
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe(
      "Navy coat",
    );
  });

  it("clears the check when the name is changed", async () => {
    renderDialog();
    pick([photo("shell.jpg")]);

    await waitFor(() => {
      expect(screen.getByLabelText("Name")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Looks right" }));
    expect(
      screen
        .getByRole("button", { name: "Looks right" })
        .getAttribute("aria-pressed"),
    ).toBe("true");

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Olive shell" },
    });

    expect(
      screen
        .getByRole("button", { name: "Looks right" })
        .getAttribute("aria-pressed"),
    ).toBe("false");
  });

  it("opens the next piece at the top with an empty tag field", async () => {
    mocks.requestGarmentDraft
      .mockResolvedValueOnce(draft("Olive rain shell", "rain-shell"))
      .mockResolvedValueOnce(draft("Navy coat", "coat"));

    renderDialog();
    pick([photo("shell.jpg"), photo("coat.jpg")]);

    await waitFor(() => {
      expect(screen.getByText("2 of 2 read")).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText("Custom tag"), {
      target: { value: "Corduroy" },
    });

    const scrollArea = document.querySelector(
      "dialog .overflow-y-auto",
    ) as HTMLElement | null;
    const pane = document.querySelector(
      '[class*="sm:p-5"]',
    ) as HTMLElement | null;
    expect(scrollArea).toBeTruthy();
    expect(pane).toBeTruthy();
    if (scrollArea) scrollArea.scrollTop = 480;
    if (pane) pane.scrollTop = 240;

    fireEvent.click(screen.getByRole("button", { name: "Looks right" }));

    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe(
      "Navy coat",
    );
    expect(scrollArea?.scrollTop).toBe(0);
    expect(pane?.scrollTop).toBe(0);
    expect((screen.getByLabelText("Custom tag") as HTMLInputElement).value).toBe(
      "",
    );
  });

  it("drops the last piece's tag state when the name check jumps", async () => {
    mocks.requestGarmentDraft
      .mockResolvedValueOnce(draft("Olive rain shell", "rain-shell"))
      .mockResolvedValueOnce(draft("Navy coat", "coat"));

    renderDialog();
    pick([photo("shell.jpg"), photo("coat.jpg")]);

    await waitFor(() => {
      expect(screen.getByText("2 of 2 read")).toBeTruthy();
    });

    // Blank the second name, then go back and start a tag on the first piece.
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "" },
    });
    const thumbnails = document.querySelectorAll("dialog aside button");
    expect(thumbnails.length).toBe(2);
    fireEvent.click(thumbnails[0]);
    fireEvent.change(screen.getByLabelText("Custom tag"), {
      target: { value: "Corduroy" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Add 2 pieces" }));

    expect(
      screen.getByText("Give every piece a name before adding them."),
    ).toBeTruthy();
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Custom tag") as HTMLInputElement).value).toBe(
      "",
    );
  });

  it("adds every read piece with the edits that were made", async () => {
    mocks.requestGarmentDraft
      .mockResolvedValueOnce(draft("Olive rain shell", "rain-shell"))
      .mockResolvedValueOnce(draft("Navy coat", "coat"));

    renderDialog();
    pick([photo("shell.jpg"), photo("coat.jpg")]);

    await waitFor(() => {
      expect(screen.getByText("2 of 2 read")).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "  Green shell  " },
    });
    fireEvent.change(screen.getByLabelText(/Description/), {
      target: { value: "Packable and light." },
    });

    fireEvent.click(screen.getByRole("button", { name: "Add 2 pieces" }));

    // Nothing was checked yet, so the save asks first and writes nothing.
    expect(
      screen.getByText(/2 pieces are not\s+checked yet\./),
    ).toBeTruthy();
    expect(mocks.createClothingItems).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Add anyway" }));

    await waitFor(() => {
      expect(mocks.createClothingItems).toHaveBeenCalledTimes(1);
    });
    expect(mocks.createClothingItems.mock.calls[0][0]).toEqual([
      {
        name: "Green shell",
        type: "rain-shell",
        color: "",
        formality: "",
        descriptors: ["thin", "short sleeve"],
        description: "Packable and light.",
      },
      {
        name: "Navy coat",
        type: "coat",
        color: "",
        formality: "",
        descriptors: ["thin", "short sleeve"],
        description: "A plain piece from the photo.",
      },
    ]);

    await waitFor(() => {
      expect(screen.getByText("Added 2 pieces.")).toBeTruthy();
    });
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("prefills the style selects and saves a change", async () => {
    mocks.requestGarmentDraft.mockResolvedValueOnce(
      draft("Olive shell", "rain-shell", "olive", "casual"),
    );
    renderDialog();
    pick([photo("shell.jpg")]);

    await waitFor(() => {
      expect(screen.getByLabelText("Name")).toBeTruthy();
    });
    expect((screen.getByLabelText("Colour") as HTMLSelectElement).value).toBe(
      "olive",
    );
    expect(
      (screen.getByLabelText("Formality") as HTMLSelectElement).value,
    ).toBe("casual");

    fireEvent.click(screen.getByRole("button", { name: "Looks right" }));
    fireEvent.change(screen.getByLabelText("Formality"), {
      target: { value: "dressy" },
    });

    // Any edit drops the check again.
    expect(
      screen
        .getByRole("button", { name: "Looks right" })
        .getAttribute("aria-pressed"),
    ).toBe("false");

    fireEvent.click(screen.getByRole("button", { name: "Add 1 piece" }));
    fireEvent.click(screen.getByRole("button", { name: "Add anyway" }));

    await waitFor(() => {
      expect(mocks.createClothingItems).toHaveBeenCalledTimes(1);
    });
    expect(mocks.createClothingItems.mock.calls[0][0]).toEqual([
      {
        name: "Olive shell",
        type: "rain-shell",
        color: "olive",
        formality: "dressy",
        descriptors: ["thin", "short sleeve"],
        description: "A plain piece from the photo.",
      },
    ]);
  });

  it("asks for a name before writing", async () => {
    renderDialog();
    pick([photo("shell.jpg")]);

    await waitFor(() => {
      expect(screen.getByLabelText("Name")).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "   " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add 1 piece" }));

    expect(
      screen.getByText("Give every piece a name before adding them."),
    ).toBeTruthy();
    expect(mocks.createClothingItems).not.toHaveBeenCalled();
  });

  it("shows the server's message when the save fails", async () => {
    mocks.createClothingItems.mockResolvedValueOnce({
      ok: false,
      message: "Those pieces could not be added. Try again.",
    });

    renderDialog();
    pick([photo("shell.jpg")]);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Add 1 piece" })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Add 1 piece" }));
    fireEvent.click(screen.getByRole("button", { name: "Add anyway" }));

    await waitFor(() => {
      expect(
        screen.getByText("Those pieces could not be added. Try again."),
      ).toBeTruthy();
    });
    expect(screen.queryByText(/Added 1 piece/)).toBeNull();
  });
});

describe("WardrobeImportDialog failures", () => {
  it("keeps the pieces already read when the daily reads run out", async () => {
    mocks.requestGarmentDraft
      .mockResolvedValueOnce(draft("Olive rain shell", "rain-shell"))
      .mockResolvedValueOnce({
        ok: false,
        error:
          "Too many photo reads for today. Add this piece by hand, or try again tomorrow.",
        rateLimited: true,
      });

    renderDialog();
    pick([photo("shell.jpg"), photo("coat.jpg")]);

    await waitFor(() => {
      expect(
        screen.getByText(/Too many photo reads for today/),
      ).toBeTruthy();
    });

    expect(screen.getByText(/ready to check/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add 1 piece" })).toBeTruthy();
    expect(screen.getByText("1 of 2 read")).toBeTruthy();
    expect(screen.getByText("Couldn't read")).toBeTruthy();
  });

  it("keeps the shared-capacity message apart from a daily limit", async () => {
    mocks.requestGarmentDraft
      .mockResolvedValueOnce(draft("Olive rain shell", "rain-shell"))
      .mockResolvedValueOnce({
        ok: false,
        error:
          "Photo reading is at capacity right now. Add this piece by hand, or try again later.",
        rateLimited: true,
      });

    renderDialog();
    pick([photo("shell.jpg"), photo("coat.jpg")]);

    await waitFor(() => {
      expect(screen.getByText(/at capacity right now/)).toBeTruthy();
    });
    expect(screen.queryByText(/ran out/)).toBeNull();
  });

  it("marks photos after a quota stop as not read", async () => {
    mocks.requestGarmentDraft
      .mockResolvedValueOnce(draft("Olive rain shell", "rain-shell"))
      .mockResolvedValueOnce({
        ok: false,
        error: "Too many photo reads for today.",
        rateLimited: true,
      });

    renderDialog();
    pick([photo("shell.jpg"), photo("coat.jpg"), photo("shorts.jpg")]);

    await waitFor(() => {
      expect(screen.getByText(/Too many photo reads for today/)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /shorts\.jpg/ }));

    expect(
      screen.getByText("Not read yet. Try again tomorrow."),
    ).toBeTruthy();
  });

  it("leaves no card reading after the reader is stopped", async () => {
    mocks.requestGarmentDraft.mockReturnValueOnce(new Promise(() => undefined));

    renderDialog();
    pick([photo("coat.jpg")]);

    await waitFor(() => {
      expect(screen.getByText("Reading photo 1 of 1…")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Stop reading" }));

    expect(screen.getByText("0 of 1 read")).toBeTruthy();
    expect(screen.getByText("Reading stopped.")).toBeTruthy();
    expect(screen.getByText("Couldn't read")).toBeTruthy();
  });

  it("takes a new folder while the stopped read is still in flight", async () => {
    let finishFirst: (value: unknown) => void = () => {};
    mocks.requestGarmentDraft.mockReturnValueOnce(
      new Promise((resolve) => {
        finishFirst = resolve;
      }),
    );

    renderDialog();
    pick([photo("coat.jpg")]);

    await waitFor(() => {
      expect(screen.getByText("Reading photo 1 of 1…")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Stop reading" }));

    // The stopped photo sits in the review, so start over from its card and
    // pick again while the abandoned request is still open.
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    mocks.requestGarmentDraft.mockResolvedValueOnce(draft("Wool coat", "coat"));
    pick([photo("linen-shirt.jpg")]);

    await waitFor(() => {
      expect(screen.getByText("1 of 1 read")).toBeTruthy();
    });

    // The abandoned run must not finish the review that replaced it.
    finishFirst(draft("Old coat", "coat"));

    await waitFor(() => {
      expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe(
        "Wool coat",
      );
    });
    expect(screen.queryByText("Not read yet. Try again tomorrow.")).toBeNull();
  });

  it("explains a photo with no garment and lets it be removed", async () => {
    mocks.requestGarmentDraft.mockResolvedValueOnce({
      ok: false,
      error: "No clear garment in that photo. Try another shot.",
    });

    renderDialog();
    pick([photo("coat.jpg")]);

    await waitFor(() => {
      expect(screen.getByText("Couldn't read")).toBeTruthy();
    });

    expect(
      screen.getByText("No clear garment in that photo. Try another shot."),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Remove this photo" }));

    expect(screen.getByText("No photos left in this import.")).toBeTruthy();
  });

  it("stops at eight tags in the review too", async () => {
    mocks.requestGarmentDraft.mockResolvedValueOnce({
      ok: true,
      draft: {
        name: "Layered jacket",
        type: "jacket",
        color: null,
        formality: null,
        descriptors: [
          "thin",
          "thick",
          "fuzzy",
          "fleece",
          "wool",
          "waterproof",
          "windproof",
          "warm",
        ],
        description: "",
      },
    });

    renderDialog();
    pick([photo("jacket.jpg")]);

    await waitFor(() => {
      expect(screen.getByLabelText("Name")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "breathable" }));

    expect(screen.getByRole("alert").textContent).toBe(
      "Use up to 8 descriptors.",
    );
  });
});
