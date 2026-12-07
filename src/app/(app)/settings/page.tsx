import type { Metadata } from "next";
import { cookies } from "next/headers";
import { SettingsSubmitButton } from "@/components/settings/settings-submit-button";
import { setTemperatureUnit } from "@/lib/actions/preferences";
import {
  parseTemperatureUnit,
  TEMPERATURE_UNIT_COOKIE,
  TEMPERATURE_UNITS,
} from "@/lib/preferences";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  await requireSession();

  const unit = parseTemperatureUnit(
    (await cookies()).get(TEMPERATURE_UNIT_COOKIE)?.value,
  );

  return (
    <div className="fade-up">
      <div className="max-w-2xl">
        <p className="eyebrow text-ink-faint">Preferences</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-0.05em] sm:text-5xl">
          Settings
        </h1>
        <p className="mt-3 max-w-xl text-pretty text-sm leading-6 text-ink-soft">
          Set how the forecast opens for you.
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
    </div>
  );
}
