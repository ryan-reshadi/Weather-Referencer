import Link from "next/link";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { LocationSearch } from "@/components/location-search";

/**
 * The forecast could not be loaded. One search control only: the header search
 * doubles as the retry here, so the panel does not repeat it.
 */
export function ForecastErrorState({
  label,
  message,
}: {
  label: string;
  message: string;
}) {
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
