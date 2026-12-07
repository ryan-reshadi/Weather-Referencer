import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, MapPin, Shirt, Sparkles } from "lucide-react";
import { ForecastWorkspace } from "@/components/forecast/forecast-workspace";
import { LocationSearch } from "@/components/location-search";
import { getWardrobe } from "@/lib/data/wardrobe";
import { recommendOutfits } from "@/lib/recommendation/engine";
import { requireSession } from "@/lib/session";
import { getForecast, WeatherError } from "@/lib/weather/open-meteo";

export const metadata: Metadata = {
  title: "Forecast",
};

type SearchParams = {
  lat?: string | string[];
  lon?: string | string[];
  label?: string | string[];
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ForecastPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const latValue = first(params.lat);
  const lonValue = first(params.lon);
  const labelValue = first(params.label);
  const lat = Number(latValue);
  const lon = Number(lonValue);
  const hasCoordinates =
    latValue != null &&
    lonValue != null &&
    latValue.trim() !== "" &&
    lonValue.trim() !== "";
  const valid =
    hasCoordinates &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180;

  const wardrobe = await getWardrobe(session.user.id);
  const label = labelValue?.slice(0, 120) || "Selected location";

  if (!valid) {
    return <ChooseLocation wardrobeCount={wardrobe.length} />;
  }

  let forecast;

  try {
    forecast = await getForecast(lat, lon);
  } catch (error) {
    const message =
      error instanceof WeatherError
        ? error.message
        : "The forecast could not be loaded right now.";

    return (
      <div className="fade-up">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow text-ink-faint">Your five-day read</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">
              Forecast
            </h1>
          </div>
          <div className="w-full sm:w-80">
            <LocationSearch initialLabel={label} compact />
          </div>
        </div>

        <section className="surface p-6 sm:p-9">
          <span className="grid size-11 place-items-center rounded-full border border-line bg-paper text-danger">
            <AlertTriangle aria-hidden="true" className="size-5" />
          </span>
          <h2 className="mt-5 text-2xl font-semibold tracking-[-0.035em]">
            We could not load that forecast.
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-ink-soft">
            {message} Try another nearby place, or search again in a moment.
          </p>
          <div className="mt-6 max-w-md">
            <LocationSearch initialLabel={label} />
          </div>
          <Link
            href="/forecast"
            className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-sky-deep hover:underline"
          >
            Start over
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </section>
      </div>
    );
  }

  const recommendations = recommendOutfits(forecast.days, wardrobe);

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <p className="text-xs leading-5 text-ink-faint">
          Search another place to refresh the five days.
        </p>
        <div className="w-full sm:w-80">
          <LocationSearch initialLabel={label} compact />
        </div>
      </div>

      <ForecastWorkspace
        forecast={forecast}
        recommendations={recommendations}
        locationLabel={label}
        wardrobeCount={wardrobe.length}
      />
    </div>
  );
}

function ChooseLocation({ wardrobeCount }: { wardrobeCount: number }) {
  return (
    <div className="fade-up">
      <div className="max-w-2xl">
        <p className="eyebrow text-ink-faint">Your five-day read</p>
        <h1 className="mt-3 text-balance text-4xl font-semibold tracking-[-0.05em] sm:text-5xl">
          Where are you headed?
        </h1>
        <p className="mt-4 max-w-xl text-pretty text-base leading-7 text-ink-soft">
          Pick a city or town. We will pull five days of weather and match them
          to the clothes already in your wardrobe.
        </p>
      </div>

      <section className="surface mt-8 grid gap-8 p-5 sm:p-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:p-10">
        <div>
          <div className="flex items-center gap-2 text-sky-deep">
            <MapPin aria-hidden="true" className="size-4" />
            <p className="eyebrow text-ink-faint">Start here</p>
          </div>
          <div className="mt-4 max-w-md">
            <LocationSearch />
          </div>
          <p className="mt-3 text-xs leading-5 text-ink-faint">
            We remember the place in the URL, so a refresh keeps your forecast.
          </p>

          <div className="mt-9 border-t border-line pt-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Shirt aria-hidden="true" className="size-4 text-ink-soft" />
                <p className="text-sm font-semibold">Your wardrobe</p>
              </div>
              <span className="numeric rounded-full border border-line px-2.5 py-1 text-xs font-semibold text-ink-soft">
                {wardrobeCount} {wardrobeCount === 1 ? "piece" : "pieces"}
              </span>
            </div>
            <p className="mt-2 max-w-md text-sm leading-6 text-ink-soft">
              {wardrobeCount > 0
                ? "Your pieces are ready. A location is all the forecast needs."
                : "Add a few pieces now, or choose a location and see the weather first."}
            </p>
            <Link
              href="/wardrobe"
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-sky-deep hover:underline"
            >
              {wardrobeCount > 0 ? "Open wardrobe" : "Build your wardrobe"}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-paper p-5 sm:p-6">
          <div className="flex items-center gap-2 text-sun">
            <Sparkles aria-hidden="true" className="size-4" />
            <p className="eyebrow text-ink-faint">What you will get</p>
          </div>
          <ol className="mt-5 space-y-4">
            {[
              {
                title: "A five-day outlook",
                body: "Temperature, feels-like, rain, humidity, wind, and UV.",
              },
              {
                title: "Up to three outfits a day",
                body: "Best match, plus lighter and warmer alternatives when your wardrobe allows.",
              },
              {
                title: "Reasons and gaps",
                body: "See why each pick works, and what is missing before you leave.",
              },
            ].map((step, index) => (
              <li key={step.title} className="flex gap-3">
                <span className="numeric mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-paper-deep text-[0.65rem] font-bold text-ink-soft">
                  0{index + 1}
                </span>
                <div>
                  <p className="text-sm font-semibold">{step.title}</p>
                  <p className="mt-0.5 text-xs leading-5 text-ink-soft">
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}
