import type { Metadata } from "next";
import { cookies } from "next/headers";
import { SavedLocationsList } from "@/components/saved-locations/saved-locations-list";
import { ConnectGoogleButton } from "@/components/settings/connect-google-button";
import { SettingsSubmitButton } from "@/components/settings/settings-submit-button";
import { setTemperatureUnit } from "@/lib/actions/preferences";
import { googleConfigured } from "@/lib/auth";
import { getLinkedProviderIds } from "@/lib/data/accounts";
import { getSavedLocations } from "@/lib/data/saved-locations";
import { oauthErrorMessage } from "@/lib/oauth-errors";
import {
  parseTemperatureUnit,
  TEMPERATURE_UNIT_COOKIE,
  TEMPERATURE_UNITS,
} from "@/lib/preferences";
import { SAVED_LOCATION_LIMIT } from "@/lib/saved-locations";
import { firstParam } from "@/lib/search-params";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Settings",
};

type SearchParams = { error?: string | string[] };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await requireSession();
  const oauthError = oauthErrorMessage(firstParam((await searchParams).error));

  const unit = parseTemperatureUnit(
    (await cookies()).get(TEMPERATURE_UNIT_COOKIE)?.value,
  );
  const savedLocations = await getSavedLocations(session.user.id);
  const googleLinked = googleConfigured
    ? (await getLinkedProviderIds()).includes("google")
    : false;

  return (
    <div className="fade-up">
      <div className="max-w-2xl">
        <p className="eyebrow text-ink-faint">Preferences</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-0.05em] sm:text-5xl">
          Settings
        </h1>
        <p className="mt-3 max-w-xl text-pretty text-sm leading-6 text-ink-soft">
          Set how the forecast opens, and keep the places you check often.
        </p>
      </div>

      <form
        action={setTemperatureUnit}
        className="surface mt-8 max-w-2xl p-5 sm:p-7"
      >
        <fieldset>
          <legend className="text-lg font-semibold tracking-[-0.025em]">
            Default temperature unit
          </legend>
          <p className="mt-1.5 max-w-lg text-sm leading-6 text-ink-soft">
            Choose what the forecast opens with. The quick °C / °F switch on the
            forecast page still changes the view for that visit.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {TEMPERATURE_UNITS.map((option) => (
              <label
                key={option.value}
                className="pressable flex cursor-pointer items-center gap-3 rounded-2xl border border-line bg-paper p-4 hover:border-line-strong has-[:checked]:border-ink/30 has-[:checked]:bg-paper-deep"
              >
                <input
                  type="radio"
                  name="unit"
                  value={option.value}
                  defaultChecked={unit === option.value}
                  className="size-4 shrink-0 accent-ink"
                />
                <span>
                  <span className="block text-sm font-semibold">
                    {option.label}
                  </span>
                  <span className="block text-xs text-ink-faint">
                    {option.symbol}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-6 flex justify-end border-t border-line pt-5">
          <SettingsSubmitButton />
        </div>
      </form>

      {googleConfigured && (
        <section className="surface mt-6 max-w-2xl p-5 sm:p-7">
          <h2 className="text-lg font-semibold tracking-[-0.025em]">
            Google sign-in
          </h2>
          <p className="mt-1.5 max-w-lg text-sm leading-6 text-ink-soft">
            Connect Google so you can sign in to this account with one click.
            Signing in with Google never joins an account automatically.
          </p>

          {oauthError && (
            <p
              role="alert"
              className="mt-4 rounded-xl border border-danger/30 bg-danger/5 px-3.5 py-3 text-xs leading-5 text-danger"
            >
              {oauthError}
            </p>
          )}

          <div className="mt-4 border-t border-line pt-4">
            <ConnectGoogleButton linked={googleLinked} />
          </div>
        </section>
      )}

      <section
        id="saved-locations"
        className="surface mt-6 max-w-2xl scroll-mt-24 p-5 sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-[-0.025em]">
              Saved locations
            </h2>
            <p className="mt-1.5 max-w-lg text-sm leading-6 text-ink-soft">
              Places you can jump back to from the account menu.
            </p>
          </div>
          <span className="numeric shrink-0 rounded-full border border-line px-2.5 py-1 text-xs font-semibold text-ink-soft">
            {savedLocations.length} of {SAVED_LOCATION_LIMIT}
          </span>
        </div>

        <div className="mt-4 border-t border-line pt-4">
          {savedLocations.length > 0 ? (
            <SavedLocationsList locations={savedLocations} />
          ) : (
            <p className="rounded-2xl border border-dashed border-line bg-paper px-4 py-5 text-sm leading-6 text-ink-soft">
              No saved places yet — open a forecast and choose Save this place.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
