# Style facts for wardrobe items — Design

**Status:** approved 2026-12-11 · **Date:** 2026-12-11 · **Size:** a project
**Plan:** [the build plan](../../plans/2026-12-11-style-facts.md)

## Intent

The app answers "what will keep me comfortable?" well: it derives warmth, rain,
wind and breathability from what the owner entered and ranks outfits against the
forecast. It says nothing about whether the pieces look right together. Two
people can own the same five garments and get the same three outfits, even when
only one of those outfits is one they would actually wear.

This design adds the smallest honest style input: two facts per garment —
**colour** and **formality** — and one rule that uses them to break weather ties.
The owner sets the facts in the form, the photo reader proposes them from
pictures, and the outfit cards explain the choice. Nothing is hidden or blocked
for style.

The owner picked this direction over user-defined pairings and over
occasion "looks". Both remain possible on top of this data; neither is in v1.

This is the style half of what the owner asked for. Personal comfort — fit,
personal warmth, body type — stays out, as the 2026-12-06 design already says,
and would be a separate project with its own design.

### Why this shape fits the code

- The engine is deterministic and explainable (design doc, 2026-12-06). Colour and
  formality extend that: two stored values, one pure rule, one sentence on the card.
- The photo reader already fills `type` and tags from a screenshot. Colour is
  visible, and formality is readable from the cut and details, unlike fabric. So
  the reader can do most of the work that would otherwise be a chore.
- Every garment can be scored, not only the ones the owner remembered to pair.

## Goals

- A wardrobe item can record one colour family and one formality band.
- The item form lets the owner set both, in create and in edit.
- The folder import and the single photo path carry both, so a batch is not a
  second-class entry.
- Outfit ranking prefers options whose pieces agree in formality and do not pile
  up accent colours. The preference appears as a reason on the card.
- An item with no style facts behaves exactly as it does today.
- Existing wardrobes keep working with no backfill and no rewrite.

## Non-goals

- Extracting a palette, detecting several colours, or storing photos.
- User-defined "pairs well with" links.
- Occasion or "look" presets (Work, Weekend, Dressy).
- Body-type, activity, or personal comfort profiles. Weather comfort stays the
  primary score; this design does not change it.
- A style score shown as a number, or a style filter that hides outfits.
- Colour harmony beyond "how many accent families meet".

## Anti-goals

- **Style beating core weather.** An outfit that is 1 °C off on a core piece
  (top, bottom, full body or outer layer) must still beat a better-dressed but
  colder one. Footwear is the exception: one degree there is worth at most 0.54
  points, so style may win that trade.
- **Style hiding an outfit.** Style never removes an option; it only reorders.
- **Style guessing.** A fact the owner did not give and the reader could not see
  stays empty. Empty is not "neutral"; it is "no opinion".
- **A second way to describe a garment.** No free-text style notes; the two enums
  are the whole vocabulary for v1.
- **Chores.** Adding 30 items must not mean 30 style decisions if the reader can
  make them first.

## Constraints

- Next.js 16 App Router, React 19, Drizzle + Neon HTTP (no transactions), the
  existing `text` columns with TypeScript enums for `type` and `category`.
- The engine must stay pure and unit-testable; no network, no database.
- The layout must hold at 360 px. The item dialog already scrolls.
- The migration is additive and nullable. Run `npm run db:migrate` before the
  deploy, because the read selects the new columns; this order is the design's
  rule, not a promise the README makes.
- The owner's existing items get no values. The demo path is a folder import.

## Approaches considered

1. **Pairs the owner teaches.** A join table of item-to-item links; the engine
   rewards pairs present in an outfit. Precise, but it does nothing until the
   owner makes pairs, and a 30-item wardrobe needs hundreds before it shows.
   Rejected for v1; it becomes cheap and useful once colour and formality exist.
2. **Style facts plus one rule (chosen).** Two values per item, one scoring term,
   one reason. Covers every garment, needs no busywork when photos exist, and
   keeps weather in charge.
3. **Looks you switch on.** Work / Weekend / Dressy presets that set the band and
   palette for the day. It needs the same per-item data, adds a control before
   the forecast is useful, and locks a whole day to one look. Deferred.

The owner chose 2. Reasons 1 and 3 were both considered against the same goal
and lost on effort-to-value, not on taste.

## Design

### Vocabulary (`src/lib/style.ts`, new)

```ts
export const CLOTHING_COLORS = [
  "black", "white", "grey", "beige", "navy",
  "blue", "green", "olive", "brown", "red",
  "pink", "purple", "yellow", "orange",
] as const;
export type ClothingColor = (typeof CLOTHING_COLORS)[number];

/** Colours that combine with anything; an outfit gets no accent from these. */
export const NEUTRAL_COLORS: ReadonlySet<ClothingColor> = new Set([
  "black", "white", "grey", "beige", "navy",
]);

export const FORMALITY_LEVELS = ["casual", "smart", "dressy"] as const;
export type Formality = (typeof FORMALITY_LEVELS)[number];

export const COLOR_LABELS: Record<ClothingColor, string>;
export const FORMALITY_LABELS: Record<Formality, string>; // Casual, Smart casual, Dressy
```

Fourteen colours is my call: eight merged navy with blue and olive with green,
and people do not describe their clothes that way. The rule only reads two
things from a colour — neutral or accent — so the list stays a naming choice,
not a scoring one.

`parseColor(value)` and `parseFormality(value)` accept only the listed values and
return `null` for anything else, the same way the wardrobe row tolerates a null
category today.

### Data

`clothing_items` gains two nullable `text` columns:

| Column | Null means | Values |
|---|---|---|
| `color` | no opinion | the 14 colour families |
| `formality` | no opinion | `casual`, `smart`, `dressy` |

No default, no backfill, no index (nothing filters on them in SQL). The
migration is one `ALTER TABLE ... ADD COLUMN` pair. `ClothingItem` gains
`color: ClothingColor | null` and `formality: Formality | null`, and
`clothingItemInputSchema` accepts both as optional enums. Rollback is dropping
two columns or reverting the code; neither touches a garment's other data.

### The rule (`src/lib/recommendation/engine.ts`)

Score every outfit from the pieces that carry facts:

```
formalities = pieces with a formality
colours     = pieces with a colour

band = 0 when formalities < 2; otherwise, over those pieces:
  0 -> +0.5       1 -> 0        2 -> -0.9

accents = 0 when colours < 2; otherwise, distinct non-neutral colours:
  0 or 1 -> +0.4  2 -> 0        3+ -> -0.5

score = clamp(band + accents, -0.9, +0.9)
```

Three calls are fixed here because the builder check showed they change the
plan, not just the copy:

1. **Two facts are needed for a term.** One piece cannot agree with anything, so
   the band term needs at least two pieces with a formality, and the accent term
   needs at least two pieces with a colour. Without this, a photo import that
   read colour on everything and formality on one piece would earn the full band
   bonus and a sentence that is not true.
2. **The clamp is symmetric.** The largest style swing is then 1.8. The smallest
   core warmth miss worth caring about — 1.0 °C on a bottom, weight 1.0 — costs
   2.0 (`warmthFit = -|warmth − target| × 2`), so style cannot beat it. An
   asymmetric clamp could not keep the anti-goal, because one outfit could gain
   the whole positive cap while another lost a larger negative one.
3. **0 and 1 accent score the same on purpose.** An all-neutral outfit and one
   with a single colour are both good ways to dress; the rule only objects to a
   pile-up of three or more.

Accessories count like any other piece when they carry a value: a scarf at
`dressy` in a casual outfit widens the span, which is the honest reading.

`styleFit(items): { score, reason }` lives in `src/lib/style.ts` beside the
vocabulary, so the rule is tested without the engine. The engine calls it once
per candidate, adds `score` to that candidate's total, and pushes `reason` after
the weather reasons.

### The reason

One sentence, pushed after every weather reason, so the four-reason cap can drop
it before it drops weather. Each sentence appears when the term it names scored
positive, whatever the combined style score is: a span-0 band keeps its sentence
even when three accents cancel it out.

| Band term | Accent term | Sentence |
|---|---|---|
| span 0, 2+ formalities | earned, ≤ 1 accent | `"One formality, and colours that sit together."` |
| span 0, 2+ formalities | earned, 2+ accents | `"One formality across the outfit."` |
| span 1 | earned, ≤ 1 accent | `"Colours that sit together."` |
| span 0, 2+ formalities | not earned (fewer than 2 colours) | `"One formality across the outfit."` |
| not earned | earned, ≤ 1 accent | `"Colours that sit together."` |
| anything else | | no reason |

A colour-only outfit never gets a formality sentence, and a formality-only
outfit never gets a colour sentence, because each sentence names what the
evidence shows.

No style warning and no style entry in `missing`. A style mismatch is a
preference, not a gap to fix before leaving the house.

### UI

**Item dialog** (`clothing-form-dialog.tsx`): a "Style" fieldset under the type
row, with two native selects and a "Not set" first option. The colour names
carry the meaning; a small swatch chip beside the select previews the current
choice. Per-option swatches inside a native `<select>` are not reliable across
browsers, and a custom listbox would add keyboard, focus and test work for no
gain here. Helper line: "The photo reader fills these when it can see them."

**Item card** (`wardrobe-manager.tsx`): the line under the type reads
`Olive · Smart casual`, or one of the two when only one is set, or nothing when
neither is. The search text also includes both labels, so "olive" finds the item.

**Folder review** (`wardrobe-import-dialog.tsx`): the same two selects above the
weather tags, so a batch can be corrected before it is added. "Looks right"
keeps its meaning: an edit to either control clears the check, as any edit does.

**Forecast card** (`forecast-workspace.tsx`): no new control. The style sentence
arrives through `reasons`, which the card already renders.

### Photo reading

`GarmentDraft` gains `color: ClothingColor | null` and
`formality: Formality | null`. The instruction adds one paragraph:

> Colour is visible, so name the garment's main colour from the list. Formality
> comes from the cut and details — a blazer's lapel, a hoodie's drawcord — and is
> how the piece would read at a casual lunch, a smart office, or a dressy
> evening. Name it only when a clear visible cue supports it; otherwise leave it
> out and never guess.

`GARMENT_RESPONSE_SCHEMA` gains both as string enums but not in `required`, so
the model can omit them. `toGarmentDraft` maps a missing or off-list value to
`null`, and `photo-client.ts` validates the same way in the browser.

No image data is stored. The privacy note in the README stays true.

### Server actions

- `createClothingItem` / `updateClothingItem`: read the two fields; an empty
  string is `null`, a value outside the list is a field error with its own
  message. An old form that sends neither still saves.
- `createClothingItems`: each entry carries the two optional fields; an invalid
  value marks that index, the same way an invalid type does today.
- No change to ownership, caps, or revalidation.

### Docs

`README.md` gains one feature bullet naming the two facts and the style reason.
The local-setup steps already run `npm run db:migrate`; they do not change.

## What is left to the builder

- Exact copy for the "Not set" label, the helper line and the two field errors.
- Swatch chip styling and select layout at 360 px.
- Test file names and fixture shapes.
- Whether the import review groups the two controls beside the type or below it.

The weights, the symmetric clamp, the "two facts for a term" rule and the
reason threshold are fixed above, not left open.

## Testing

- `style.ts`: parse accepts each value, rejects "olive " with a space and
  "denim"; neutral set membership; the clamp.
- Rule table: all unknown → 0; same band + 1 accent → best; 2-band span → floor;
  3 accents → penalty; 0 and 1 accent score the same; two pieces with facts but
  a third without → the third is ignored, not treated as neutral; one known
  formality and one known colour → no band term and no accent term (each needs
  two pieces); a colour-only outfit gets no formality sentence.
- Engine: style breaks a tie between two weather-equal candidates; style cannot
  beat a 1.0 °C warmth miss on a bottom, which is the smallest core miss and the
  binding case for the symmetric clamp; a wardrobe with no style facts produces
  the same outfit ids as the current engine.
- Reader: colour and formality map from the model reply; off-list values drop;
  a missing value stays null.
- Form dialog: controls render, edit prefills, submit sends the values, the
  errors show.
- Import review: drafts prefill, edits send, "Looks right" clears on an edit.
- Actions: create, update and batch persist both fields; invalid values fail
  with the right field or index.
- Card: `Olive · Smart casual` renders; unknown renders nothing.
- Migration: generate and inspect; two nullable columns, no data change.

## Success, and how we would know

The owner's own wardrobe is the test. After one folder import, the best match
for a day should be an outfit the owner would wear without changing it, and the
card should say one true thing about why. Whether the outfit feels styled is the
owner's call, not a metric.

## Risks and rollback

- **Opinionated palette.** The rule nudges; it never hides. A wrong nudge shows
  up as a different best match, which the owner can correct by fixing the two
  facts that caused it.
- **Reader errors.** The review step exists for exactly this. A wrong colour is
  one select away from right, and the item form is editable later.
- **Formality is subjective.** Labels say the bands in words; the doc keeps them
  coarse, so two people reading "Smart casual" mean roughly the same thing.
- **Sparse data early.** Items without facts leave the engine unchanged, so the
  feature is invisible rather than wrong until the wardrobe carries values.
- **Style strength is a dial.** ±0.9 is my call. Moving it changes the
  anti-goal, so that is a deliberate change, not a tuning accident.
- **Rollback.** Revert the deploy first; the columns can stay unused. Dropping
  them loses style facts only.

## Open questions

None that change what gets built. The four items above under "What is left to
the builder" are calls a competent builder can make without the owner.
