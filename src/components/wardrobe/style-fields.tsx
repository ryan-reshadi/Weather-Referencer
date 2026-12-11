"use client";

import {
  CLOTHING_COLORS,
  COLOR_LABELS,
  COLOR_SWATCHES,
  FORMALITY_LABELS,
  FORMALITY_LEVELS,
  type ClothingColor,
  type Formality,
} from "@/lib/style";

type StyleFacts = {
  color: ClothingColor | null;
  formality: Formality | null;
};

/**
 * One optional colour and one optional formality. Render inside a fieldset so
 * the two selects carry a shared legend.
 */
export function StyleFields({
  idPrefix,
  color,
  formality,
  onChange,
}: {
  idPrefix: string;
  color: ClothingColor | null;
  formality: Formality | null;
  onChange: (facts: StyleFacts) => void;
}) {
  const selectClass =
    "h-11 w-full rounded-xl border border-line bg-paper pr-3.5 text-sm text-ink focus:border-line-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2";

  return (
    <>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-color`} className="text-sm font-semibold">
            Colour
          </label>
          <div className="relative mt-2">
            <span
              aria-hidden="true"
              data-swatch={color ?? "none"}
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 rounded-full border border-line-strong"
              style={{
                backgroundColor: color ? COLOR_SWATCHES[color] : "transparent",
              }}
            />
            <select
              id={`${idPrefix}-color`}
              name="color"
              value={color ?? ""}
              onChange={(event) =>
                onChange({
                  color: (event.target.value || null) as ClothingColor | null,
                  formality,
                })
              }
              className={`${selectClass} pl-10`}
            >
              <option value="">Not set</option>
              {CLOTHING_COLORS.map((option) => (
                <option key={option} value={option}>
                  {COLOR_LABELS[option]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-formality`}
            className="text-sm font-semibold"
          >
            Formality
          </label>
          <select
            id={`${idPrefix}-formality`}
            name="formality"
            value={formality ?? ""}
            onChange={(event) =>
              onChange({
                color,
                formality: (event.target.value || null) as Formality | null,
              })
            }
            className={`${selectClass} mt-2 px-3.5`}
          >
            <option value="">Not set</option>
            {FORMALITY_LEVELS.map((option) => (
              <option key={option} value={option}>
                {FORMALITY_LABELS[option]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="mt-2 text-xs leading-5 text-ink-faint">
        Optional. The photo reader fills these when it can see them.
      </p>
    </>
  );
}
