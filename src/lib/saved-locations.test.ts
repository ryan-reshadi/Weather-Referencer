import { describe, expect, it } from "vitest";
import {
  SAVED_LOCATION_LABEL_MAX,
  isSavedPlace,
  normalizeSavedLocationLabel,
  savedPlace,
} from "./saved-locations";

const BROOKLYN = {
  id: "place-1",
  label: "Brooklyn, New York, US",
  latitude: 40.6501,
  longitude: -73.9496,
};

describe("normalizeSavedLocationLabel", () => {
  it("trims a usable label", () => {
    expect(normalizeSavedLocationLabel("  London, England, GB  ")).toBe(
      "London, England, GB",
    );
  });

  it("rejects blank and non-text values", () => {
    expect(normalizeSavedLocationLabel("   ")).toBeNull();
    expect(normalizeSavedLocationLabel(null)).toBeNull();
    expect(normalizeSavedLocationLabel(42)).toBeNull();
  });

  it("caps the label at the forecast's own limit", () => {
    expect(normalizeSavedLocationLabel("A".repeat(140))).toHaveLength(
      SAVED_LOCATION_LABEL_MAX,
    );
  });
});

describe("savedPlace", () => {
  it("rounds coordinates to four decimals", () => {
    expect(
      savedPlace("London, England, GB", {
        latitude: 51.50735,
        longitude: -0.12776,
      }),
    ).toEqual({
      label: "London, England, GB",
      latitude: 51.5074,
      longitude: -0.1278,
    });
  });

  it("keeps whole-number coordinates untouched", () => {
    expect(savedPlace("Null Island", { latitude: 0, longitude: 0 })).toEqual({
      label: "Null Island",
      latitude: 0,
      longitude: 0,
    });
  });
});

describe("isSavedPlace", () => {
  it("matches a place at the same rounded coordinates", () => {
    expect(
      isSavedPlace([BROOKLYN], { latitude: 40.65012, longitude: -73.94961 }),
    ).toBe(true);
  });

  it("does not match a different place", () => {
    expect(
      isSavedPlace([BROOKLYN], { latitude: 40.65, longitude: -73.9 }),
    ).toBe(false);
  });

  it("matches nothing when no places are saved", () => {
    expect(isSavedPlace([], { latitude: 40.6501, longitude: -73.9496 })).toBe(
      false,
    );
  });
});
