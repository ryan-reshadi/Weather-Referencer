import type { ClothingItem } from "@/lib/clothing";
import { styleFit, type StyleFit } from "@/lib/style";
import type { DailyForecast } from "@/lib/weather/types";
import { profileWardrobe } from "./attributes";
import { FEELS_TEMPERATURE_TOKEN } from "./types";
import type {
  DayRecommendation,
  ItemProfile,
  Outfit,
  OutfitItem,
  OutfitLabel,
  RecommendationResult,
} from "./types";

export type DayContext = {
  feels: number;
  targetWarmth: number;
  targetTop: number;
  targetBottom: number;
  targetOuter: number;
  outerNeeded: boolean;
  rainRisk: number;
  windRisk: boolean;
  humid: boolean;
  cold: boolean;
  freezing: boolean;
  hot: boolean;
  snow: boolean;
  highUv: boolean;
};

export type OutfitCandidate = {
  top?: ItemProfile;
  bottom?: ItemProfile;
  fullBody?: ItemProfile;
  outer?: ItemProfile;
  footwear?: ItemProfile;
  accessories: ItemProfile[];
};

type ScoredCandidate = OutfitCandidate & {
  score: number;
  warmth: number;
  coreKey: string;
  style: StyleFit;
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const round = (value: number) => Math.round(value * 10) / 10;

export function buildContext(day: DailyForecast): DayContext {
  const feels = day.feelsLikeMaxC * 0.68 + day.feelsLikeMinC * 0.32;
  const rainRisk = clamp(
    Math.max(
      day.rainChance,
      day.precipitationMm >= 2 ? 65 : day.precipitationMm > 0.2 ? 35 : 0,
    ),
    0,
    100,
  );
  const windRisk = day.windMaxKmh >= 30 || day.windGustKmh >= 45;
  const snow = [71, 73, 75, 77, 85, 86].includes(day.weatherCode);
  const targetWarmth =
    feels >= 28
      ? 0.9
      : feels >= 24
        ? 1.6
        : feels >= 20
          ? 2.3
          : feels >= 16
            ? 3.2
            : feels >= 11
              ? 4.2
              : feels >= 6
                ? 5.2
                : feels >= 0
                  ? 6.2
                  : 7.2;

  return {
    feels,
    targetWarmth,
    targetTop: clamp(
      targetWarmth * 0.62,
      feels <= 8 ? 4.2 : 0.4,
      5.2,
    ),
    targetBottom: clamp(
      targetWarmth * 0.45,
      feels <= 8 ? 2.2 : 0.4,
      3.4,
    ),
    targetOuter: clamp(targetWarmth - 2.2, 0.4, 5),
    outerNeeded: targetWarmth >= 3.4 || rainRisk >= 45 || windRisk,
    rainRisk,
    windRisk,
    humid: day.humidityMean >= 70 && feels >= 18,
    cold: feels <= 8,
    freezing: feels <= 2,
    hot: feels >= 26,
    snow,
    highUv: day.uvMax >= 6,
  };
}

function warmthFit(profile: ItemProfile, target: number) {
  return -Math.abs(profile.warmth - target) * 2;
}

function scoreTop(profile: ItemProfile, context: DayContext) {
  return (
    warmthFit(profile, context.targetTop) +
    (context.humid ? profile.breathability * 1.2 : 0) +
    (context.rainRisk >= 45 ? profile.rain * 0.25 : 0)
  );
}

function scoreBottom(profile: ItemProfile, context: DayContext) {
  return (
    warmthFit(profile, context.targetBottom) +
    (context.humid ? profile.breathability * 0.8 : 0) +
    (context.snow ? profile.rain * 0.8 : 0)
  );
}

function scoreOuter(profile: ItemProfile, context: DayContext) {
  if (!context.outerNeeded) {
    return (
      -Math.max(0, profile.warmth - 2.4) * 1.5 -
      profile.rain * 0.15
    );
  }

  return (
    warmthFit(profile, context.targetOuter) * 0.95 +
    (context.rainRisk / 100) * profile.rain * 3.2 +
    (context.windRisk ? profile.wind * 1.6 : 0) +
    (context.humid ? profile.breathability * 0.2 : 0)
  );
}

function scoreFootwear(profile: ItemProfile, context: DayContext) {
  let score = 0;

  if (context.snow || context.freezing) {
    score += profile.warmth * 1.2 + profile.rain * 1.5;
  } else if (context.cold) {
    score += profile.warmth * 0.9 + profile.rain * 0.6;
  } else if (context.hot) {
    score -= Math.max(0, profile.warmth - 1.6) * 1.2;
    score += profile.breathability * 0.3;
  }

  if (context.rainRisk >= 45) {
    score += profile.rain * 1.6;
  }

  return score;
}

function scoreFullBody(profile: ItemProfile, context: DayContext) {
  return (
    warmthFit(profile, context.targetWarmth * 0.9) * 1.1 +
    (context.humid ? profile.breathability * 1.1 : 0) +
    (context.rainRisk >= 45 ? profile.rain * 0.4 : 0)
  );
}

function isWetOuter(profile: ItemProfile | undefined) {
  return Boolean(profile && profile.rain >= 1);
}

function isWindOuter(profile: ItemProfile | undefined) {
  return Boolean(profile && profile.wind >= 1);
}

function pickAccessories(profiles: ItemProfile[], context: DayContext) {
  const accessories = profiles
    .filter((profile) => profile.item.category === "accessory")
    .sort((a, b) => a.item.name.localeCompare(b.item.name));
  const picks: ItemProfile[] = [];
  const add = (profile: ItemProfile | undefined) => {
    if (!profile || picks.some((pick) => pick.item.id === profile.item.id)) {
      return;
    }
    if (picks.length < 2) picks.push(profile);
  };

  if (context.rainRisk >= 45) {
    add(
      accessories.find((profile) => profile.item.type === "umbrella") ??
        accessories.find((profile) => profile.rain >= 1.5),
    );
  }

  if (context.cold || context.freezing) {
    add(accessories.find((profile) => profile.item.type === "scarf"));
    add(accessories.find((profile) => profile.item.type === "gloves"));
    add(accessories.find((profile) => profile.item.type === "hat"));
  }

  if (context.highUv) {
    add(accessories.find((profile) => profile.item.type === "hat"));
  }

  return picks;
}

function scoreCandidate(candidate: OutfitCandidate, context: DayContext) {
  const topScore = candidate.top ? scoreTop(candidate.top, context) * 1.1 : 0;
  const bottomScore = candidate.bottom
    ? scoreBottom(candidate.bottom, context) * 1
    : 0;
  const fullBodyScore = candidate.fullBody
    ? scoreFullBody(candidate.fullBody, context) * 1.3
    : 0;
  const outerScore = candidate.outer
    ? scoreOuter(candidate.outer, context) * 1.2
    : context.outerNeeded
      ? -2.5
      : 0;
  const footwearScore = candidate.footwear
    ? scoreFootwear(candidate.footwear, context) * 0.45
    : -0.4;

  return (
    topScore +
    bottomScore +
    fullBodyScore +
    outerScore +
    footwearScore
  );
}

function totalWarmth(candidate: OutfitCandidate) {
  return round(
    [
      candidate.top,
      candidate.bottom,
      candidate.fullBody,
      candidate.outer,
      candidate.footwear,
      ...candidate.accessories,
    ]
      .filter((profile): profile is ItemProfile => Boolean(profile))
      .reduce((sum, profile) => sum + profile.warmth, 0),
  );
}

function coreKey(candidate: OutfitCandidate) {
  return [
    candidate.fullBody?.item.id ?? "",
    candidate.top?.item.id ?? "",
    candidate.bottom?.item.id ?? "",
  ]
    .filter(Boolean)
    .join(":");
}

function allItems(candidate: OutfitCandidate): ItemProfile[] {
  return [
    candidate.top,
    candidate.bottom,
    candidate.fullBody,
    candidate.outer,
    candidate.footwear,
    ...candidate.accessories,
  ].filter((profile): profile is ItemProfile => Boolean(profile));
}

export function buildWarnings(
  candidate: OutfitCandidate,
  context: DayContext,
) {
  const warnings = new Set<string>();

  if (context.rainRisk >= 50 && !isWetOuter(candidate.outer)) {
    warnings.add(
      "Rain is likely, but no rain-ready outer layer is in this outfit.",
    );
  }

  if (context.windRisk && !isWindOuter(candidate.outer)) {
    warnings.add(
      "It will be windy, but no wind-resistant outer layer is in this outfit.",
    );
  }

  if (!candidate.footwear) {
    warnings.add("Add footwear to complete this outfit.");
  }

  if (!candidate.top && !candidate.fullBody) {
    warnings.add("Add a top or full-body item to complete this outfit.");
  }

  if (!candidate.bottom && !candidate.fullBody) {
    warnings.add("Add a bottom to complete this outfit.");
  }

  return [...warnings];
}

/** The parts an outfit still lacks; a full-body item covers top and bottom. */
export function missingParts(candidate: OutfitCandidate) {
  return [
    !candidate.top && !candidate.fullBody ? "top" : "",
    !candidate.bottom && !candidate.fullBody ? "bottom" : "",
    !candidate.footwear ? "footwear" : "",
  ].filter(Boolean);
}

function buildReasons(candidate: ScoredCandidate, context: DayContext) {
  const reasons: string[] = [];

  if (context.rainRisk >= 45 && isWetOuter(candidate.outer)) {
    reasons.push(
      `Rain-ready outer layer for a ${Math.round(context.rainRisk)}% chance.`,
    );
  }

  if (
    context.humid &&
    allItems(candidate).some((profile) => profile.breathability >= 1.2)
  ) {
    reasons.push("Breathable layers for humid air.");
  }

  if (context.snow) {
    reasons.push("Warm, water-resistant choices for snow.");
  } else if (context.cold) {
    reasons.push(
      `Warm layers for a feels-like ${FEELS_TEMPERATURE_TOKEN} day.`,
    );
  } else if (context.hot) {
    reasons.push(
      `Light layers for a feels-like ${FEELS_TEMPERATURE_TOKEN} day.`,
    );
  }

  if (context.windRisk && isWindOuter(candidate.outer)) {
    reasons.push("Wind-resistant shell for a gusty day.");
  }

  if (reasons.length === 0) {
    reasons.push(
      `Layers matched to a feels-like ${FEELS_TEMPERATURE_TOKEN} day.`,
    );
  }

  if (candidate.style.reason) reasons.push(candidate.style.reason);

  return reasons.slice(0, 4);
}

function toOutfit(
  candidate: ScoredCandidate,
  label: OutfitLabel,
  context: DayContext,
): Outfit {
  const items: OutfitItem[] = allItems(candidate).map((profile) => ({
    id: profile.item.id,
    name: profile.item.name,
    type: profile.item.type,
    category: profile.item.category,
    cues: profile.cues,
  }));

  return {
    id: [
      label,
      candidate.fullBody?.item.id ?? "regular",
      candidate.top?.item.id ?? "no-top",
      candidate.bottom?.item.id ?? "no-bottom",
      candidate.outer?.item.id ?? "no-outer",
      candidate.footwear?.item.id ?? "no-footwear",
    ].join("-"),
    label,
    items,
    reasons: buildReasons(candidate, context),
    warnings: buildWarnings(candidate, context),
    missing: missingParts(candidate),
    warmth: candidate.warmth,
    score: round(candidate.score),
    feelsC: context.feels,
  };
}

function labelFor(outfit: ScoredCandidate, best: ScoredCandidate, index: number) {
  if (index === 0) return "Best match" satisfies OutfitLabel;
  if (outfit.warmth < best.warmth - 0.4) {
    return "Lighter option" satisfies OutfitLabel;
  }
  if (outfit.warmth > best.warmth + 0.4) {
    return "Warmer option" satisfies OutfitLabel;
  }
  return "Another option" satisfies OutfitLabel;
}

function summarize(context: DayContext) {
  const temperature =
    context.feels >= 28
      ? "Hot"
      : context.feels >= 22
        ? "Warm"
        : context.feels >= 15
          ? "Mild"
          : context.feels >= 7
            ? "Cool"
            : context.feels >= 0
              ? "Cold"
              : "Freezing";

  const details: string[] = [];
  if (context.snow) details.push("snow");
  else if (context.rainRisk >= 50) details.push("rain likely");
  else if (context.rainRisk >= 30) details.push("a chance of rain");
  if (context.humid) details.push("humid");
  if (context.windRisk) details.push("windy");
  if (context.highUv) details.push("high UV");

  return details.length
    ? `${temperature}, with ${details.slice(0, 3).join(", ")}.`
    : `${temperature} and settled.`;
}

/** Warnings worth repeating for the whole day: only those every outfit has. */
export function sharedWarnings(outfits: Outfit[]) {
  if (outfits.length === 0) return [];

  return outfits[0].warnings.filter((warning) =>
    outfits.every((outfit) => outfit.warnings.includes(warning)),
  );
}

export function recommendDay(
  day: DailyForecast,
  profiles: ItemProfile[],
): DayRecommendation {
  const context = buildContext(day);
  const accessories = pickAccessories(profiles, context);
  const allTops = profiles
    .filter((profile) => profile.item.category === "top")
    .sort((a, b) => scoreTop(b, context) - scoreTop(a, context));
  const eligibleTops = allTops.filter(
    (profile) =>
      profile.warmth >= context.targetTop - 2.2 &&
      profile.warmth <= context.targetTop + 3.2,
  );
  const tops = (eligibleTops.length > 0 ? eligibleTops : allTops).slice(0, 5);
  const allBottoms = profiles
    .filter((profile) => profile.item.category === "bottom")
    .sort((a, b) => scoreBottom(b, context) - scoreBottom(a, context));
  const eligibleBottoms = allBottoms.filter(
    (profile) => profile.warmth >= context.targetBottom - 1.2,
  );
  const bottoms = (
    eligibleBottoms.length > 0 ? eligibleBottoms : allBottoms
  ).slice(0, 5);
  const fullBodies = profiles
    .filter((profile) => profile.item.category === "full_body")
    .filter(
      (profile) =>
        context.feels > 14 ||
        profile.warmth >= context.targetWarmth * 0.5,
    )
    .sort((a, b) => scoreFullBody(b, context) - scoreFullBody(a, context))
    .slice(0, 4);
  const outers = profiles
    .filter((profile) => profile.item.category === "outerwear")
    .sort((a, b) => scoreOuter(b, context) - scoreOuter(a, context))
    .slice(0, 4);
  const footwear = profiles
    .filter((profile) => profile.item.category === "footwear")
    .filter(
      (profile) => context.feels >= 18 || profile.item.type !== "sandals",
    )
    .sort((a, b) => scoreFootwear(b, context) - scoreFootwear(a, context))
    .slice(0, 4);

  const outerOptions: Array<ItemProfile | undefined> = context.outerNeeded
    ? [...outers, undefined]
    : [undefined, ...outers.slice(0, 2)];
  const footwearOptions: Array<ItemProfile | undefined> = footwear.length
    ? footwear
    : [undefined];

  const candidates: OutfitCandidate[] = [];

  for (const top of tops) {
    for (const bottom of bottoms) {
      for (const outer of outerOptions) {
        for (const shoe of footwearOptions) {
          candidates.push({
            top,
            bottom,
            outer,
            footwear: shoe,
            accessories,
          });
        }
      }
    }
  }

  for (const fullBody of fullBodies) {
    for (const outer of outerOptions) {
      for (const shoe of footwearOptions) {
        candidates.push({
          fullBody,
          outer,
          footwear: shoe,
          accessories,
        });
      }
    }
  }

  const scored: ScoredCandidate[] = candidates
    .map((candidate) => {
      const style = styleFit(
        allItems(candidate).map((profile) => profile.item),
      );

      return {
        ...candidate,
        style,
        score: scoreCandidate(candidate, context) + style.score,
        warmth: totalWarmth(candidate),
        coreKey: coreKey(candidate),
      };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.coreKey.localeCompare(b.coreKey);
    });

  const chosen: ScoredCandidate[] = [];
  const seen = new Set<string>();

  for (const candidate of scored) {
    if (chosen.length >= 3) break;
    if (!candidate.coreKey || seen.has(candidate.coreKey)) continue;
    seen.add(candidate.coreKey);
    chosen.push(candidate);
  }

  const outfits = chosen.map((candidate, index) =>
    toOutfit(candidate, labelFor(candidate, chosen[0], index), context),
  );

  const warnings = new Set(sharedWarnings(outfits));

  if (profiles.length === 0) {
    warnings.add("Add clothes to your wardrobe to get outfit suggestions.");
  } else if (outfits.length === 0) {
    warnings.add(
      "Add at least one top and one bottom, or a full-body item, to build an outfit.",
    );
  }

  return {
    day,
    outfits,
    summary: summarize(context),
    warnings: [...warnings],
  };
}

export function recommendOutfits(
  days: DailyForecast[],
  wardrobe: ClothingItem[],
): RecommendationResult {
  const profiles = profileWardrobe(wardrobe);

  return {
    days: days.map((day) => recommendDay(day, profiles)),
    wardrobeCount: wardrobe.length,
  };
}
