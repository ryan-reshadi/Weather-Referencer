"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Droplets,
  Shirt,
  Sparkles,
  Sun,
  Thermometer,
  Umbrella,
  Wind,
} from "lucide-react";
import { WeatherIcon } from "@/components/weather-icon";
import { CATEGORY_LABELS, TYPE_LABELS } from "@/lib/clothing";
import {
  calendarDate,
  longDate,
  temperature,
  type TemperatureUnit,
  uvLabel,
  weekday,
} from "@/lib/forecast/format";
import { activeDayIndex } from "@/lib/forecast/selection";
import { TEMPERATURE_UNITS } from "@/lib/preferences";
import {
  FEELS_TEMPERATURE_TOKEN,
  type Outfit,
  type RecommendationResult,
} from "@/lib/recommendation/types";
import type { Forecast, WeatherIconKey } from "@/lib/weather/types";

function iconTone(icon: WeatherIconKey) {
  if (icon === "sun" || icon === "partly-cloudy") return "text-sun";
  if (icon === "rain" || icon === "drizzle" || icon === "thunder") return "text-rain";
  if (icon === "snow" || icon === "sleet") return "text-sky-deep";
  return "text-ink-soft";
}

export function ForecastWorkspace({
  forecast,
  recommendations,
  locationLabel,
  wardrobeCount,
  initialUnit,
}: {
  forecast: Forecast;
  recommendations: RecommendationResult;
  locationLabel: string;
  wardrobeCount: number;
  initialUnit: TemperatureUnit;
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [unit, setUnit] = useState<TemperatureUnit>(initialUnit);
  const activeIndex = activeDayIndex(recommendations.days.length, selectedIndex);
  const selected = recommendations.days[activeIndex];
  const day = selected.day;

  return (
    <div className="fade-up">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="eyebrow text-ink-faint">Five-day forecast</p>
          <h1 className="mt-2 truncate text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">
            {locationLabel}
          </h1>
          <p className="mt-2 text-sm text-ink-soft">
            {longDate(forecast.days[0].date)} – {longDate(forecast.days.at(-1)!.date)}
          </p>
        </div>

        <div
          role="group"
          aria-label="Temperature unit"
          className="inline-flex w-fit shrink-0 rounded-full border border-line bg-paper-raised p-1 shadow-sm"
        >
          {TEMPERATURE_UNITS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setUnit(option.value)}
              aria-pressed={unit === option.value}
              className={`pressable rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                unit === option.value
                  ? "bg-ink text-paper"
                  : "text-ink-soft hover:text-ink"
              }`}
            >
              {option.symbol}
            </button>
          ))}
        </div>
      </div>

      <div
        role="group"
        aria-label="Choose a forecast day"
        className="mt-6 grid grid-cols-5 gap-1.5 sm:gap-2.5"
      >
        {recommendations.days.map((recommendation, index) => {
          const forecastDay = recommendation.day;
          const active = index === activeIndex;

          return (
            <button
              key={forecastDay.date}
              type="button"
              onClick={() => setSelectedIndex(index)}
              aria-pressed={active}
              aria-label={`${index === 0 ? "Today" : weekday(forecastDay.date)} ${calendarDate(forecastDay.date)}: ${forecastDay.condition}, high ${temperature(forecastDay.tempMaxC, unit)} degrees, low ${temperature(forecastDay.tempMinC, unit)} degrees`}
              className={`pressable min-w-0 rounded-2xl border px-1.5 py-3 text-center sm:px-3 sm:py-4 ${
                active
                  ? "border-ink/25 bg-ink text-paper shadow-lift"
                  : "border-line bg-paper-raised text-ink hover:border-line-strong hover:bg-paper-deep"
              }`}
            >
              <span
                className={`block text-[0.65rem] font-semibold uppercase tracking-[0.12em] sm:text-[0.7rem] ${
                  active ? "text-paper/65" : "text-ink-faint"
                }`}
              >
                {index === 0 ? "Today" : weekday(forecastDay.date)}
              </span>
              <span
                className={`mt-1 block text-[0.65rem] font-medium sm:text-xs ${
                  active ? "text-paper/75" : "text-ink-soft"
                }`}
              >
                {calendarDate(forecastDay.date)}
              </span>
              <WeatherIcon
                icon={forecastDay.icon}
                className={`mx-auto my-2 size-6 sm:my-3 sm:size-8 ${
                  active ? "text-paper" : iconTone(forecastDay.icon)
                }`}
              />
              <span className="numeric block text-sm font-semibold sm:text-base">
                {temperature(forecastDay.tempMaxC, unit)}°
              </span>
              <span
                className={`numeric mt-0.5 block text-[0.65rem] sm:text-xs ${
                  active ? "text-paper/65" : "text-ink-faint"
                }`}
              >
                {temperature(forecastDay.tempMinC, unit)}°
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.18fr_0.82fr]">
        <section className="surface overflow-hidden">
          <div className="flex flex-col gap-6 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-7">
            <div>
              <p className="eyebrow text-ink-faint">{longDate(day.date)}</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-0.035em]">
                {day.condition}
              </h2>
              <div className="mt-5 flex items-end gap-4">
                <WeatherIcon
                  icon={day.icon}
                  className={`size-14 sm:size-16 ${iconTone(day.icon)}`}
                  label={day.condition}
                />
                <div>
                  <p className="numeric text-6xl font-medium leading-none tracking-[-0.065em] sm:text-7xl">
                    {temperature(day.tempMaxC, unit)}°
                  </p>
                  <p className="mt-2 text-sm text-ink-soft">
                    Feels like {temperature(day.feelsLikeMaxC, unit)}° · Low{" "}
                    {temperature(day.tempMinC, unit)}°
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-2xl border border-line bg-paper p-4 text-sm sm:min-w-48">
              <div>
                <p className="text-xs text-ink-faint">Feels low</p>
                <p className="numeric mt-1 text-lg font-semibold">
                  {temperature(day.feelsLikeMinC, unit)}°
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-faint">Feels high</p>
                <p className="numeric mt-1 text-lg font-semibold">
                  {temperature(day.feelsLikeMaxC, unit)}°
                </p>
              </div>
              <div className="col-span-2 border-t border-line pt-3 text-xs leading-5 text-ink-soft">
                {day.humidityMean >= 70
                  ? "Humidity will make the air feel heavier."
                  : "Humidity should stay comfortable."}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 border-t border-line sm:grid-cols-4">
            <Stat
              icon={Umbrella}
              label="Rain"
              value={`${day.rainChance}%`}
              note={`${day.precipitationMm} mm`}
            />
            <Stat
              icon={Droplets}
              label="Humidity"
              value={`${day.humidityMean}%`}
              note="Daily average"
            />
            <Stat
              icon={Wind}
              label="Wind"
              value={`${day.windMaxKmh} km/h`}
              note={`Gusts ${day.windGustKmh}`}
            />
            <Stat
              icon={Sun}
              label="UV index"
              value={String(day.uvMax)}
              note={uvLabel(day.uvMax)}
            />
          </div>
        </section>

        <aside className="surface-flat flex flex-col justify-between p-5 sm:p-7">
          <div>
            <div className="flex items-center gap-2 text-sun">
              <Sparkles aria-hidden="true" className="size-4" />
              <p className="eyebrow text-ink-faint">The read</p>
            </div>
            <p className="mt-4 text-balance text-2xl font-semibold leading-tight tracking-[-0.04em]">
              {selected.summary}
            </p>
            <p className="mt-3 text-sm leading-6 text-ink-soft">
              {wardrobeCount > 0
                ? `${wardrobeCount} ${wardrobeCount === 1 ? "piece" : "pieces"} considered from your wardrobe.`
                : "Your wardrobe is empty, so there is nothing to build an outfit from yet."}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            <Link
              href="/wardrobe"
              className="pressable inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2.5 text-xs font-semibold text-paper hover:bg-sky-deep"
            >
              <Shirt aria-hidden="true" className="size-3.5" />
              {wardrobeCount > 0 ? "Edit wardrobe" : "Add clothes"}
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-2 text-xs font-medium text-ink-soft">
              <Thermometer aria-hidden="true" className="size-3.5" />
              {TEMPERATURE_UNITS.find((option) => option.value === unit)?.label}
            </span>
          </div>
        </aside>
      </div>

      <section className="mt-10" aria-labelledby="outfit-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow text-ink-faint">What to wear</p>
            <h2
              id="outfit-heading"
              className="mt-2 text-2xl font-semibold tracking-[-0.04em] sm:text-3xl"
            >
              {selected.outfits.length
                ? "Outfits from your closet"
                : "A little more to work with"}
            </h2>
          </div>
          <p className="max-w-sm text-xs leading-5 text-ink-faint">
            Ranked by weather fit. Every piece comes from the wardrobe you
            entered.
          </p>
        </div>

        {selected.warnings.length > 0 && (
          <div
            role="status"
            className="mt-5 rounded-2xl border border-sun/35 bg-sun/10 px-4 py-3 text-sm leading-6 text-ink-soft"
          >
            <span className="font-semibold text-ink">Worth knowing: </span>
            {selected.warnings.join(" ")}
          </div>
        )}

        {selected.outfits.length > 0 ? (
          <div className="mt-5 grid gap-4 lg:grid-cols-3">
            {selected.outfits.map((outfit) => (
              <OutfitCard
                key={outfit.id}
                outfit={outfit}
                unit={unit}
                repeated={selected.warnings}
              />
            ))}
          </div>
        ) : (
          <div className="surface-flat mt-5 p-6 sm:p-8">
            <p className="text-lg font-semibold tracking-[-0.025em]">
              Add a top and a bottom — or a dress or jumpsuit.
            </p>
            <p className="mt-2 max-w-xl text-sm leading-6 text-ink-soft">
              The forecast is ready. Once your wardrobe has a complete outfit,
              recommendations will appear here.
            </p>
            <Link
              href="/wardrobe"
              className="pressable mt-5 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-xs font-semibold text-paper hover:bg-sky-deep"
            >
              <Shirt aria-hidden="true" className="size-3.5" />
              Build your wardrobe
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: typeof Umbrella;
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className="border-b border-r border-line p-4 last:border-r-0 sm:border-b-0 sm:p-5">
      <div className="flex items-center gap-2 text-ink-faint">
        <Icon aria-hidden="true" className="size-4" />
        <span className="text-xs font-medium">{label}</span>
      </div>
      <p className="numeric mt-2 text-xl font-semibold">{value}</p>
      <p className="mt-0.5 text-[0.7rem] text-ink-faint">{note}</p>
    </div>
  );
}

/**
 * Reasons carry a placeholder where the day's feels-like temperature goes, so
 * they can follow the same °C / °F switch as the rest of the view.
 */
function reasonText(reason: string, outfit: Outfit, unit: TemperatureUnit) {
  return reason.replace(
    FEELS_TEMPERATURE_TOKEN,
    `${temperature(outfit.feelsC, unit)}°`,
  );
}

function OutfitCard({
  outfit,
  unit,
  repeated,
}: {
  outfit: Outfit;
  unit: TemperatureUnit;
  /** Warnings the day banner already prints, so they are not repeated here. */
  repeated: readonly string[];
}) {
  const best = outfit.label === "Best match";
  const warnings = outfit.warnings.filter(
    (warning) => !repeated.includes(warning),
  );

  return (
    <article
      className={`flex flex-col rounded-2xl border p-5 ${
        best
          ? "border-ink/20 bg-paper-raised shadow-soft"
          : "border-line bg-paper-raised/65"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="rounded-full border border-line px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-ink-soft">
          {outfit.label}
        </span>
        <span className="text-xs text-ink-faint">
          {outfit.items.length} {outfit.items.length === 1 ? "piece" : "pieces"}
        </span>
      </div>

      <ul className="mt-4 space-y-2.5">
        {outfit.items.map((item) => (
          <li
            key={`${outfit.id}-${item.id}`}
            className="rounded-xl border border-line bg-paper px-3 py-2.5"
          >
            <p className="text-sm font-semibold leading-5">{item.name}</p>
            <p className="mt-0.5 text-[0.65rem] font-medium uppercase tracking-[0.1em] text-ink-faint">
              {CATEGORY_LABELS[item.category]} · {TYPE_LABELS[item.type]}
            </p>
            {item.cues.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {item.cues.slice(0, 2).map((cue) => (
                  <span
                    key={cue}
                    className="rounded-full bg-paper-deep px-2 py-0.5 text-[0.6rem] font-medium text-ink-soft"
                  >
                    {cue}
                  </span>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>

      {outfit.reasons.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <p className="eyebrow text-ink-faint">Why this works</p>
          <ul className="mt-2.5 space-y-1.5">
            {outfit.reasons.map((reason) => (
              <li
                key={reason}
                className="flex items-start gap-2 text-xs leading-5 text-ink-soft"
              >
                <Check
                  aria-hidden="true"
                  className="mt-0.5 size-3.5 shrink-0 text-rain"
                />
                {reasonText(reason, outfit, unit)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <p className="eyebrow text-ink-faint">Before you go</p>
          <ul className="mt-2 space-y-1.5">
            {warnings.map((warning) => (
              <li
                key={warning}
                className="flex items-start gap-2 text-xs leading-5 text-ink-soft"
              >
                <AlertTriangle
                  aria-hidden="true"
                  className="mt-0.5 size-3.5 shrink-0 text-sun"
                />
                {warning}
              </li>
            ))}
          </ul>
        </div>
      )}

      {outfit.missing.length > 0 && (
        <p className="mt-4 rounded-xl border border-line bg-paper-deep px-3 py-2 text-[0.7rem] leading-5 text-ink-soft">
          Missing from this outfit: {outfit.missing.join(", ")}.
        </p>
      )}
    </article>
  );
}
