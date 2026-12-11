import { describe, expect, it, vi } from "vitest";
import { CLOTHING_TYPES, DESCRIPTOR_PRESETS } from "@/lib/clothing";
import { CLOTHING_COLORS, FORMALITY_LEVELS } from "@/lib/style";
import { profileItem } from "@/lib/recommendation/attributes";
import {
  analyzeGarmentImage,
  CLOTHING_PHOTO_TYPES,
  GARMENT_INSTRUCTION,
  GARMENT_RESPONSE_SCHEMA,
  toGarmentDraft,
  type GarmentFetcher,
  type GarmentImage,
} from "./garment";

const photo: GarmentImage = { image: "aGVsbG8=", mimeType: "image/jpeg" };

const solidReply = {
  name: "Olive rain shell",
  type: "rain-shell",
  color: "olive",
  formality: "casual",
  descriptors: ["waterproof", "windproof"],
  description: "Packable shell with taped seams.",
};

/** A provider reply shaped like the real one, with no network involved. */
function reply(text: string) {
  return new Response(
    JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
    { status: 200 },
  );
}

function draftReply(draft: object = solidReply) {
  return reply(JSON.stringify(draft));
}

describe("toGarmentDraft", () => {
  it("keeps a complete reply", () => {
    expect(toGarmentDraft(solidReply)).toEqual(solidReply);
  });

  it("keeps a colour and a formality from the lists", () => {
    expect(toGarmentDraft(solidReply)).toMatchObject({
      color: "olive",
      formality: "casual",
    });
  });

  it("keeps the draft when the style values are off-list", () => {
    const draft = toGarmentDraft({
      ...solidReply,
      color: "denim",
      formality: "smart casual",
    });

    expect(draft?.name).toBe("Olive rain shell");
    expect(draft?.color).toBeNull();
    expect(draft?.formality).toBeNull();
  });

  it("reads missing style facts as no opinion", () => {
    const draft = toGarmentDraft({
      ...solidReply,
      color: undefined,
      formality: undefined,
    });

    expect(draft?.color).toBeNull();
    expect(draft?.formality).toBeNull();
  });

  it("rejects a type outside the app's vocabulary", () => {
    expect(toGarmentDraft({ ...solidReply, type: "spacesuit" })).toBeNull();
  });

  it("rejects other, because a photo should name a real garment", () => {
    expect(toGarmentDraft({ ...solidReply, type: "other" })).toBeNull();
  });

  it("reads a type case-insensitively", () => {
    expect(toGarmentDraft({ ...solidReply, type: " Rain-Shell " })?.type).toBe(
      "rain-shell",
    );
  });

  it("treats an empty name as no garment", () => {
    expect(toGarmentDraft({ ...solidReply, name: "   " })).toBeNull();
    expect(toGarmentDraft({ ...solidReply, name: "x" })).toBeNull();
    expect(toGarmentDraft({ ...solidReply, name: undefined })).toBeNull();
  });

  it("rejects a reply that is not an object", () => {
    expect(toGarmentDraft(null)).toBeNull();
    expect(toGarmentDraft("rain shell")).toBeNull();
    expect(toGarmentDraft(42)).toBeNull();
  });

  it("drops descriptors the engine does not understand", () => {
    const draft = toGarmentDraft({
      ...solidReply,
      descriptors: ["Waterproof", "chartreuse", "neoprene", "WIND PROOF"],
    });

    expect(draft?.descriptors).toEqual(["waterproof"]);
  });

  it("lowercases, dedupes, and drops non-text descriptors", () => {
    const draft = toGarmentDraft({
      ...solidReply,
      descriptors: ["Wool", "wool", " thick ", 7, null],
    });

    expect(draft?.descriptors).toEqual(["wool", "thick"]);
  });

  it("ignores a descriptors field that is not a list", () => {
    expect(
      toGarmentDraft({ ...solidReply, descriptors: "waterproof" })?.descriptors,
    ).toEqual([]);
  });

  it("stops at eight descriptors", () => {
    const draft = toGarmentDraft({
      ...solidReply,
      descriptors: DESCRIPTOR_PRESETS,
    });

    expect(draft?.descriptors).toHaveLength(8);
  });

  it("collapses whitespace and caps the long text fields", () => {
    const draft = toGarmentDraft({
      ...solidReply,
      name: `  ${"a".repeat(120)}  `,
      description: `line one\n\nline   two ${"b".repeat(600)}`,
    });

    expect(draft?.name).toHaveLength(80);
    expect(draft?.description.startsWith("line one line two ")).toBe(true);
    expect(draft?.description).toHaveLength(500);
  });

  it("treats a missing description as empty", () => {
    expect(toGarmentDraft({ ...solidReply, description: undefined })?.description).toBe(
      "",
    );
  });

  it("produces a draft the recommendation engine can profile", () => {
    const draft = toGarmentDraft({
      name: "Chunky knit",
      type: "sweater",
      descriptors: ["wool", "thick"],
      description: "Midweight knit.",
    });
    if (!draft) throw new Error("expected a draft");

    const profile = profileItem({
      id: "item-1",
      name: draft.name,
      type: draft.type,
      category: "top",
      color: null,
      formality: null,
      descriptors: draft.descriptors,
      description: draft.description,
    });

    // Sweater base warmth plus the wool and thick cues.
    expect(profile.warmth).toBeGreaterThan(4);
    expect(profile.cues).toContain("wool or fleece");
  });
});

describe("the prompt and response schema", () => {
  it("lists every garment type the catalog has, minus other", () => {
    expect(GARMENT_RESPONSE_SCHEMA.properties.type.enum).toEqual([
      ...CLOTHING_PHOTO_TYPES,
    ]);
    expect(CLOTHING_PHOTO_TYPES).toHaveLength(CLOTHING_TYPES.length - 1);
    expect(CLOTHING_PHOTO_TYPES).not.toContain("other");
  });

  it("offers the style lists but asks for neither", () => {
    expect(GARMENT_RESPONSE_SCHEMA.properties.color.enum).toEqual([
      ...CLOTHING_COLORS,
    ]);
    expect(GARMENT_RESPONSE_SCHEMA.properties.formality.enum).toEqual([
      ...FORMALITY_LEVELS,
    ]);
    expect(GARMENT_RESPONSE_SCHEMA.required).not.toContain("color");
    expect(GARMENT_RESPONSE_SCHEMA.required).not.toContain("formality");
  });

  it("asks for style only when the photo shows a clear cue", () => {
    expect(GARMENT_INSTRUCTION).toContain("main colour");
    expect(GARMENT_INSTRUCTION).toContain("blazer's lapel");
    expect(GARMENT_INSTRUCTION).toContain("hoodie's drawcord");
    expect(GARMENT_INSTRUCTION).toContain("casual lunch");
    expect(GARMENT_INSTRUCTION).toContain("clear visible cue");
    expect(GARMENT_INSTRUCTION).toContain("never guess");
  });

  it("limits descriptors to the preset chips", () => {
    expect(GARMENT_RESPONSE_SCHEMA.properties.descriptors.items.enum).toEqual([
      ...DESCRIPTOR_PRESETS,
    ]);
    expect(GARMENT_RESPONSE_SCHEMA.required).toEqual([
      "name",
      "type",
      "descriptors",
      "description",
    ]);
  });

  it("tells the model not to guess fabric or weatherproofing", () => {
    expect(GARMENT_INSTRUCTION).toContain("check the label");
    expect(GARMENT_INSTRUCTION).toContain("never guess");
    expect(GARMENT_INSTRUCTION).toContain("empty name");
    expect(GARMENT_INSTRUCTION).toContain("waterproof");
  });

  it("asks for sleeve length only when the arms are in frame", () => {
    expect(GARMENT_INSTRUCTION).toContain("long sleeve");
    expect(GARMENT_INSTRUCTION).toContain("short sleeve");
    expect(GARMENT_INSTRUCTION).toContain("never add more than one");
    expect(GARMENT_INSTRUCTION).toContain("out of frame");
  });

  it("asks for the cues a camera can judge when the fabric is not visible", () => {
    expect(GARMENT_INSTRUCTION).toContain("empty list");
    expect(GARMENT_INSTRUCTION).toContain("loose");
    expect(GARMENT_INSTRUCTION).toContain("bulk");
  });

  it("asks for a three-quarter sleeve instead of rounding it", () => {
    expect(GARMENT_INSTRUCTION).toContain("three-quarter sleeve");
    expect(GARMENT_INSTRUCTION).toContain("forearm");
    expect(GARMENT_INSTRUCTION).toContain("never round");
  });

  it("offers every sleeve tag in the schema enum", () => {
    const enumValues = GARMENT_RESPONSE_SCHEMA.properties.descriptors.items.enum;

    expect(enumValues).toContain("short sleeve");
    expect(enumValues).toContain("three-quarter sleeve");
    expect(enumValues).toContain("long sleeve");
  });
});

describe("analyzeGarmentImage", () => {
  it("reports a missing key without calling anyone", async () => {
    const fetcher = vi.fn<GarmentFetcher>();

    const result = await analyzeGarmentImage(photo, {
      apiKey: undefined,
      fetcher,
    });

    expect(result).toEqual({ ok: false, failure: "not-configured" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sends the photo with the schema pinned to the app's vocabulary", async () => {
    const fetcher = vi.fn<GarmentFetcher>(async () => draftReply());

    const result = await analyzeGarmentImage(photo, {
      apiKey: "test-key",
      fetcher,
    });

    expect(result).toEqual({ ok: true, draft: solidReply });
    expect(fetcher).toHaveBeenCalledTimes(1);

    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
    );
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe(
      "test-key",
    );

    const body = JSON.parse(String(init.body));
    expect(body.systemInstruction.parts[0].text).toBe(GARMENT_INSTRUCTION);
    expect(body.contents[0].parts[0].inlineData).toEqual({
      mimeType: "image/jpeg",
      data: photo.image,
    });
    expect(body.generationConfig).toMatchObject({
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: GARMENT_RESPONSE_SCHEMA,
    });
  });

  it("honours a configured model", async () => {
    const fetcher = vi.fn<GarmentFetcher>(async () => draftReply());

    await analyzeGarmentImage(photo, {
      apiKey: "test-key",
      model: "gemini-3.8-flash",
      fetcher,
    });

    expect(fetcher.mock.calls[0][0]).toContain("models/gemini-3.8-flash:");
  });

  it("maps a 429 to the rate-limit failure", async () => {
    const fetcher = vi.fn<GarmentFetcher>(
      async () => new Response("quota", { status: 429 }),
    );

    await expect(
      analyzeGarmentImage(photo, { apiKey: "test-key", fetcher }),
    ).resolves.toEqual({ ok: false, failure: "rate-limited" });
  });

  it("maps any other provider status to a provider failure", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const fetcher = vi.fn<GarmentFetcher>(
      async () => new Response("upstream exploded", { status: 500 }),
    );

    try {
      await expect(
        analyzeGarmentImage(photo, { apiKey: "test-key", fetcher }),
      ).resolves.toEqual({ ok: false, failure: "provider-error" });

      // The status only: an upstream body could carry the key or the prompt.
      expect(consoleError).toHaveBeenCalledWith(
        "Garment photo reader answered",
        500,
      );
    } finally {
      consoleError.mockRestore();
    }
  });

  it("retries once when the connection drops, then succeeds", async () => {
    const fetcher = vi
      .fn<GarmentFetcher>()
      .mockRejectedValueOnce(new TypeError("network down"))
      .mockResolvedValueOnce(draftReply());

    await expect(
      analyzeGarmentImage(photo, { apiKey: "test-key", fetcher }),
    ).resolves.toEqual({ ok: true, draft: solidReply });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("gives up after one retry instead of looping", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const fetcher = vi.fn<GarmentFetcher>(async () => {
      throw new TypeError("network down");
    });

    try {
      await expect(
        analyzeGarmentImage(photo, { apiKey: "test-key", fetcher }),
      ).resolves.toEqual({ ok: false, failure: "provider-error" });
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(consoleError).toHaveBeenCalledWith(
        "Garment photo could not be read",
        expect.any(TypeError),
      );
    } finally {
      consoleError.mockRestore();
    }
  });

  it("does not retry a provider answer, only a dropped connection", async () => {
    const fetcher = vi.fn<GarmentFetcher>(
      async () => new Response("upstream exploded", { status: 500 }),
    );

    await expect(
      analyzeGarmentImage(photo, { apiKey: "test-key", fetcher }),
    ).resolves.toEqual({ ok: false, failure: "provider-error" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("skips the retry when there is no budget left for it", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const fetcher = vi.fn<GarmentFetcher>(async () => {
      throw new TypeError("network down");
    });

    try {
      await expect(
        analyzeGarmentImage(photo, {
          apiKey: "test-key",
          fetcher,
          timeoutMs: 1_000,
        }),
      ).resolves.toEqual({ ok: false, failure: "provider-error" });
      // A retry started here would abort on arrival, so it is not started.
      expect(fetcher).toHaveBeenCalledTimes(1);
    } finally {
      consoleError.mockRestore();
    }
  });

  it("reports unreadable when the reply is not JSON", async () => {
    const fetcher = vi.fn<GarmentFetcher>(async () => reply("not json"));

    await expect(
      analyzeGarmentImage(photo, { apiKey: "test-key", fetcher }),
    ).resolves.toEqual({ ok: false, failure: "unreadable" });
  });

  it("reports unreadable when the reply holds no garment", async () => {
    const fetcher = vi.fn<GarmentFetcher>(async () => draftReply({ ...solidReply, name: "" }));

    await expect(
      analyzeGarmentImage(photo, { apiKey: "test-key", fetcher }),
    ).resolves.toEqual({ ok: false, failure: "unreadable" });
  });

  it("reports unreadable when the reply has no candidate text", async () => {
    const fetcher = vi.fn<GarmentFetcher>(
      async () => new Response(JSON.stringify({ candidates: [] }), { status: 200 }),
    );

    await expect(
      analyzeGarmentImage(photo, { apiKey: "test-key", fetcher }),
    ).resolves.toEqual({ ok: false, failure: "unreadable" });
  });
});
