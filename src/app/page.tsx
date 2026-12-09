import Link from "next/link";
import { redirect } from "next/navigation";
import { CloudRain, CloudSun, Shirt, Sparkles } from "lucide-react";
import { Logo } from "@/components/logo";
import { AuthForm } from "@/components/auth-form";
import { SignInButton } from "@/components/sign-in-button";
import { WeatherIcon } from "@/components/weather-icon";
import { emailEnabled, googleConfigured } from "@/lib/auth";
import { oauthErrorMessage } from "@/lib/oauth-errors";
import { safeCallbackPath } from "@/lib/routing";
import { firstParam } from "@/lib/search-params";
import { getSession } from "@/lib/session";

const FEATURES = [
  {
    icon: CloudSun,
    eyebrow: "Five-day forecast",
    title: "The weather that actually matters",
    body: "Feels-like temperature, rain chance, humidity, wind, and UV for the next five days — all in one calm view.",
  },
  {
    icon: Shirt,
    eyebrow: "Your wardrobe",
    title: "Clothes you already own",
    body: "Catalogue the pieces you reach for. Describe the fabric once and the app remembers how it handles heat, rain, and wind.",
  },
  {
    icon: Sparkles,
    eyebrow: "Clear reasoning",
    title: "An outfit, with its receipts",
    body: "Every suggestion explains the weather it is answering, calls out missing layers, and never invents a piece you do not have.",
  },
];

type SearchParams = {
  error?: string | string[];
  next?: string | string[];
};

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const callbackURL = safeCallbackPath(firstParam(params.next));
  const oauthError = oauthErrorMessage(firstParam(params.error));
  const session = await getSession();

  if (session) {
    redirect(callbackURL);
  }

  return (
    <div className="weather-atmosphere min-h-dvh overflow-hidden">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Logo />
        <div className="flex items-center gap-2 sm:gap-5">
          <Link
            href="#how-it-works"
            className="hidden rounded-full px-3 py-2 text-sm font-medium text-ink-soft transition-colors hover:text-ink sm:block"
          >
            How it works
          </Link>
          <Link
            href="#sign-in"
            className="pressable rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-paper hover:bg-sky-deep"
          >
            Sign in
          </Link>
        </div>
      </header>

      <main>
      <section className="mx-auto grid w-full max-w-6xl items-center gap-14 px-5 pb-20 pt-12 sm:px-8 sm:pt-20 lg:grid-cols-[1.06fr_0.94fr] lg:gap-10 lg:pt-24">
        <div className="fade-up">
          <p className="eyebrow text-ink-faint">Weather, translated</p>
          <h1 className="mt-5 max-w-3xl text-balance text-[2.8rem] font-semibold leading-[0.98] tracking-[-0.055em] sm:text-6xl lg:text-[4.8rem]">
            Dress for the sky.
            <span className="block text-sky-deep">Not the guesswork.</span>
          </h1>
          <p className="mt-6 max-w-xl text-pretty text-lg leading-8 text-ink-soft">
            Five days of weather, matched to the clothes already in your
            wardrobe. Know what to wear before you open the closet.
          </p>

          <div id="sign-in" className="mt-8 max-w-md scroll-mt-24">
            <div className="surface p-5 sm:p-6">
              {oauthError && (
                <p
                  role="alert"
                  className="mb-5 rounded-xl border border-danger/30 bg-danger/5 px-3.5 py-3 text-xs leading-5 text-danger"
                >
                  {oauthError}
                </p>
              )}

              {googleConfigured && (
                <>
                  <SignInButton
                    configured
                    callbackURL={callbackURL}
                    showNote={false}
                  />
                  <div
                    aria-hidden="true"
                    className="my-5 flex items-center gap-3"
                  >
                    <span className="h-px flex-1 bg-line" />
                    <span className="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-ink-faint">
                      or
                    </span>
                    <span className="h-px flex-1 bg-line" />
                  </div>
                </>
              )}
              <AuthForm callbackURL={callbackURL} mailEnabled={emailEnabled} />
            </div>
          </div>

          <dl className="mt-11 grid max-w-lg grid-cols-3 gap-4 border-t border-line pt-6">
            <div>
              <dt className="text-xs font-medium text-ink-faint">Forecast</dt>
              <dd className="mt-1 text-sm font-semibold">5 days</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-ink-faint">Outfits</dt>
              <dd className="mt-1 text-sm font-semibold">Up to 3 a day</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-ink-faint">Wardrobe</dt>
              <dd className="mt-1 text-sm font-semibold">Yours only</dd>
            </div>
          </dl>
        </div>

        <div className="relative mx-auto w-full max-w-md lg:mr-0">
          <div
            aria-hidden="true"
            className="absolute -right-16 -top-20 size-64 rounded-full bg-sun/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-16 -left-12 size-56 rounded-full bg-sky/15 blur-3xl"
          />
          <div className="surface relative overflow-hidden p-5 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow text-ink-faint">Today in</p>
                <p className="mt-1 text-lg font-semibold tracking-[-0.02em]">
                  Brooklyn, NY
                </p>
              </div>
              <span className="rounded-full border border-line px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-ink-faint">
                Sample
              </span>
            </div>

            <div className="mt-9 flex items-end justify-between gap-4">
              <div>
                <WeatherIcon
                  icon="partly-cloudy"
                  className="size-10 text-sun"
                  label="Partly cloudy"
                />
                <p className="numeric mt-5 text-7xl font-medium leading-none tracking-[-0.07em]">
                  18°
                </p>
                <p className="mt-2 text-sm font-medium text-ink-soft">
                  Partly cloudy
                </p>
              </div>
              <div className="pb-1 text-right text-sm leading-7 text-ink-soft">
                <p>
                  High <span className="numeric font-semibold text-ink">20°</span>
                </p>
                <p>
                  Low <span className="numeric font-semibold text-ink">11°</span>
                </p>
                <p className="mt-1 text-xs text-rain">Rain by 4 PM</p>
              </div>
            </div>

            <div className="mt-8 rounded-2xl border border-line bg-paper p-4 sm:p-5">
              <div className="flex items-center justify-between gap-4">
                <p className="eyebrow text-ink-faint">Wear this</p>
                <span className="inline-flex items-center gap-1.5 text-[0.7rem] font-medium text-rain">
                  <CloudRain aria-hidden="true" className="size-3.5" />
                  Rain-ready
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                {["Rain shell", "Wool sweater", "Blue jeans", "Rain boots"].map(
                  (piece, index) => (
                    <div
                      key={piece}
                      className="rounded-xl border border-line bg-paper-raised px-3 py-2.5 text-xs font-medium text-ink-soft"
                    >
                      <span className="mr-2 text-[0.6rem] font-bold uppercase tracking-[0.12em] text-ink-faint">
                        0{index + 1}
                      </span>
                      {piece}
                    </div>
                  ),
                )}
              </div>
            </div>

            <p className="mt-4 text-[0.7rem] leading-5 text-ink-faint">
              A sample forecast and recommendation. Your wardrobe stays yours.
            </p>
          </div>
        </div>
      </section>

      <section
        id="how-it-works"
        className="border-t border-line bg-paper-raised/45"
      >
        <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="max-w-2xl">
            <p className="eyebrow text-ink-faint">How it works</p>
            <h2 className="mt-4 text-balance text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">
              A short path from forecast to front door.
            </h2>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {FEATURES.map((feature, index) => {
              const Icon = feature.icon;

              return (
                <article
                  key={feature.title}
                  className="surface-flat flex flex-col p-5 sm:p-6"
                >
                  <div className="flex items-center justify-between gap-4">
                    <span className="grid size-10 place-items-center rounded-full border border-line bg-paper text-ink-soft">
                      <Icon aria-hidden="true" className="size-[1.125rem]" />
                    </span>
                    <span className="numeric text-xs font-semibold text-ink-faint">
                      0{index + 1}
                    </span>
                  </div>
                  <p className="eyebrow mt-6 text-ink-faint">{feature.eyebrow}</p>
                  <h3 className="mt-2 text-lg font-semibold tracking-[-0.025em]">
                    {feature.title}
                  </h3>
                  <p className="mt-3 text-sm leading-6 text-ink-soft">
                    {feature.body}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
        <div className="surface flex flex-col items-start justify-between gap-6 p-6 sm:flex-row sm:items-center sm:p-9">
          <div>
            <p className="eyebrow text-ink-faint">Ready when you are</p>
            <h2 className="mt-3 max-w-xl text-balance text-2xl font-semibold tracking-[-0.04em] sm:text-3xl">
              Your wardrobe already has the answer.
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-ink-soft">
              Create an account, add a few pieces, and let the forecast do the
              rest.
            </p>
          </div>
          <Link
            href="#sign-in"
            className="pressable inline-flex items-center justify-center rounded-full bg-ink px-6 py-3.5 text-sm font-semibold text-paper shadow-lift hover:bg-sky-deep"
          >
            Get started
          </Link>
        </div>
      </section>
      </main>

      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-6 text-xs text-ink-faint sm:px-8">
        <p>Weather Referencer · made for the clothes you already own.</p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <a
            href="https://open-meteo.com/"
            target="_blank"
            rel="noreferrer"
            className="underline decoration-line-strong underline-offset-4 hover:text-ink"
          >
            Weather data by Open-Meteo
          </a>
          <span aria-hidden="true">·</span>
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
            className="underline decoration-line-strong underline-offset-4 hover:text-ink"
          >
            Search results © OpenStreetMap contributors
          </a>
        </div>
      </footer>
    </div>
  );
}
