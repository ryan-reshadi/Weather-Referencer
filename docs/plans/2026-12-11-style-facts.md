# Build plan — style facts on wardrobe items

**Status:** built in commits `5d0d360`–`9e0a19f` · **Source:** [the design](../superpowers/specs/2026-12-11-style-facts-design.md)
**Built in this order:** the data, then the rule, then every way a fact arrives (photo
reader, item form, folder import), then the card and the docs. Each step leaves the app
working and the suite passing. Every commit uses the repo's usual imperative subject and
Codebuff footer.

## Done when

- An item can carry a colour and a formality, and an item without them behaves as today.
- The engine breaks near-ties with the rule and says why in one sentence.
- The photo reader proposes both facts, the form and the import review let you correct
  them, and the item card shows them.
- `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass.
- The migration runs before the deploy that selects the new columns.

## Contracts

Fix these first; every later step depends on the names. Do not change them mid-build.

```ts
// src/lib/style.ts (new, pure: no server-only, no React, no engine imports)
export const CLOTHING_COLORS = [
  "black", "white", "grey", "beige", "navy",
  "blue", "green", "olive", "brown", "red",
  "pink", "purple", "yellow", "orange",
] as const;
export type ClothingColor = (typeof CLOTHING_COLORS)[number];
export const NEUTRAL_COLORS: ReadonlySet<ClothingColor> = new Set([
  "black", "white", "grey", "beige", "navy",
]);

export const FORMALITY_LEVELS = ["casual", "smart", "dressy"] as const;
export type Formality = (typeof FORMALITY_LEVELS)[number];

export const COLOR_LABELS: Record<ClothingColor, string>;
export const FORMALITY_LABELS: Record<Formality, string>; // Casual, Smart casual, Dressy

export function parseColor(value: unknown): ClothingColor | null;
export function parseFormality(value: unknown): Formality | null;

export type StyleFacts = {
  color: ClothingColor | null;
  formality: Formality | null;
};
export type StyleFit = { score: number; reason: string | null };
export function styleFit(items: readonly StyleFacts[]): StyleFit;
```

```ts
// changed elsewhere
type ClothingItem = { /* existing fields */ color: ClothingColor | null; formality: Formality | null };

type GarmentDraft = { /* existing fields */ color: ClothingColor | null; formality: Formality | null };

type WardrobeImportEntry = { /* existing fields */ color?: string; formality?: string };
```

The rule, fixed in the design and not left open:

| Input | Points |
|---|---|
| Band span 0, with 2+ pieces that have a formality | +0.5 |
| Band span 1 | 0 |
| Band span 2 | −0.9 |
| 0 or 1 accent colour, with 2+ pieces that have a colour | +0.4 |
| 2 accent colours | 0 |
| 3+ accent colours | −0.5 |
| Sum, clamped | −0.9 to +0.9 |

A term needs two pieces. The reason is chosen by the term that scored positive, not by
the total: "One formality, and colours that sit together." / "One formality across the
outfit." / "Colours that sit together." No reason when neither term is positive.

## Steps

### 1. Data and vocabulary

**Files:** `src/lib/style.ts` (new), `src/lib/clothing.ts`, `src/lib/db/schema.ts`,
`drizzle/` (generated), `src/lib/data/wardrobe.ts`.

**Change:**

1. Create `style.ts` with the vocabulary and the two parse helpers only. `parseColor`
   trims and lowercases, then returns the value only if it is in the list; everything
   else is `null`. Same shape for `parseFormality`.
2. `clothingItems` gains `color: text("color")` and `formality: text("formality")` after
   `category`. No default, no index.
3. Run `npm run db:generate`. Inspect the new `drizzle/000N_*.sql` and snapshot: exactly
   two `ADD COLUMN` statements, both nullable text, nothing else.
4. `ClothingItem` gains `color` and `formality`, both required and nullable, so a fixture
   that forgets them fails typecheck instead of drifting.
5. `clothingItemInputSchema` gains `color` and `formality` as optional enums. No custom
   message: a value outside the list is a field error, and an empty string is handled in
   the action, not here.
6. `getWardrobe` selects both columns and maps them through `parseColor` /
   `parseFormality`, so a stray value in the database reads as "no opinion".

**Tests:**

- `src/lib/clothing.test.ts`: the input schema accepts a valid pair, accepts neither
  field, and rejects `"denim"` and `"Smart Casual"` (case and space).
- `src/lib/style.test.ts` (new): each parse helper accepts every listed value once,
  normalises `" Olive "` and `"OLIVE"` to `"olive"`, and returns `null` for `"denim"`,
  `"smart casual"`, and non-strings such as `7` and `null`.
- `src/lib/data/wardrobe.test.ts`: a row with both values maps to the unions; a row with
  nulls maps to nulls; a row with `"plum"` maps to `null`.
- Update every `ClothingItem` literal helper the typecheck names (the engine, attribute,
  wardrobe page and manager tests build them by hand). Give each helper the two nulls as
  defaults, so later tests opt in.

**Verify:** `npx vitest run src/lib/style.test.ts src/lib/clothing.test.ts src/lib/data/wardrobe.test.ts && npm run typecheck`

**Commit:** `Store a colour and a formality on wardrobe items`

### 2. The rule, alone

**Files:** `src/lib/style.ts`, `src/lib/style.test.ts`.

**Change:** add `styleFit`. Build `formalities` and `colours` as filtered lists, then:

- band: 0 unless there are at least two formalities; otherwise 0 → +0.5, 1 → 0,
  2 → −0.9 by `FORMALITY_LEVELS.indexOf`.
- accents: 0 unless there are at least two colours; otherwise the count of distinct
  non-neutral colours → 0 or 1 → +0.4, 2 → 0, 3+ → −0.5.
- score: `Math.max(-0.9, Math.min(0.9, band + accents))`.
- reason: if the band term is positive and the accent term is positive → the both-terms
  sentence; else if the band term is positive → the formality sentence; else if the
  accent term is positive → the colour sentence; else `null`. A span-2 outfit with two
  accents gets no formality sentence, because its span is 2 and its colour term scores 0.

**Tests, one per row of the table and one per reason branch:**

- no facts, and one fact only, → `{ score: 0, reason: null }` (each term needs two).
- casual olive top + casual black bottom + black shoes → `+0.9`, both-terms reason.
- casual olive top + smart black bottom + black shoes → `+0.4`, colour reason.
- casual olive top + dressy blue bottom + black shoes → `−0.9`, `null` (two accents
  cancel the colour term, and the band is negative).
- casual olive top + casual blue bottom + casual red shoes → `0.0`, and the formality
  sentence still appears (per-term reason, not the total).
- casual olive top + dressy blue bottom + dressy red shoes → `−1.4` clamped to `−0.9`.
- casual black top + smart white bottom → `+0.4`, colour sentence, because two known
  colours with no accent still count.
- one known colour beside pieces with no formality either → `0`, `null` (the accent
  term needs two colours).

**Verify:** `npx vitest run src/lib/style.test.ts && npm run typecheck`

**Commit:** `Score an outfit on one formality and a calm palette`

### 3. The engine uses the rule

**Files:** `src/lib/recommendation/engine.ts`, `src/lib/recommendation/engine.test.ts`.

**Change:**

1. `ScoredCandidate` gains `style: StyleFit`.
2. In the `candidates.map`, compute `const style = styleFit(allItems(candidate))` once,
   then set `style` and `score: scoreCandidate(candidate, context) + style.score`. Do not
   add the style term inside `scoreCandidate`, or it runs twice.
3. `buildReasons` takes the scored candidate, keeps its current order, and pushes
   `candidate.style.reason` after the weather reasons and after the fallback sentence,
   before `slice(0, 4)`. A full weather list can still drop it; that is the design.
4. Do not touch `buildWarnings`, `missingParts`, the sort comparator, or the label rule.

**Tests:**

- The four existing weather cases still pass with no style facts (they use the fixture
  wardrobe, which now carries nulls).
- No regression: before adding the style term, record the `hotDry` outfit ids from
  step 1's code in the test; after the term lands, the same ids must come back.
- Tie-break: two wardrobes with the same weather scores, one dressed as a set and one
  clashing, put the set first.
- The invariant: two wardrobes that differ only in which bottom they hold and in the
  style facts of their shared pieces. Bottom A is pinned at the day's `targetBottom`
  (assert it); bottom B is exactly 1.0 below it (inside the −1.2 eligibility window, so
  it is scored, not filtered). Give A and B the same rain and breathability (assert
  both), and give the shared top and shoes the same descriptors in both wardrobes, so
  only warmth and style differ. Wardrobe A's outfit sits at the style floor (−0.9);
  B's sits at the ceiling (+0.9). Assert each run returns its outfit and that A's wins.
  This is the binding case for the ±0.9 clamp: 1.8 of style cannot cover a 2.0 miss.
- The style sentence is the last reason when it appears, and is absent when the outfit
  has no facts.

**Verify:** `npx vitest run src/lib/recommendation/engine.test.ts && npm run typecheck`

**Commit:** `Let style break weather ties, never weather`

### 4. The photo reader proposes both facts

**Files:** `src/lib/vision/contract.ts`, `src/lib/vision/garment.ts`,
`src/lib/vision/photo-client.ts`, their tests, plus every `GarmentDraft` fixture the
typecheck names.

**Change:**

1. `GarmentDraft` gains `color` and `formality`, both nullable, imported from
   `@/lib/style` (pure, so it stays safe in the browser bundle).
2. `GARMENT_INSTRUCTION` gains one paragraph: colour is visible and comes from the list;
   formality comes from the cut and details (a blazer's lapel, a hoodie's drawcord) and
   needs a clear cue; leave either out rather than guess.
3. `GARMENT_RESPONSE_SCHEMA` gains both as string enums; add neither to `required`, so
   the model can omit them.
4. `toGarmentDraft` maps both through the parse helpers. A missing or off-list value is
   `null`, never a rejection of the whole draft.
5. `photo-client.ts` `readDraft` does the same, so a hand-made reply cannot put `"plum"`
   in the form.

**Tests:**

- `garment.test.ts`: a reply with both maps them; a reply with `"denim"` and
  `"smart casual"` gives nulls but keeps the draft; a reply without them gives nulls; the
  instruction names the two cues and the no-guess rule.
- `photo-client.test.ts`: a valid draft keeps both; an off-list colour becomes null; a
  missing field becomes null.
- Fixtures: add the two nulls to the `draft()` helpers in the dialog and page tests.

**Verify:** `npx vitest run src/lib/vision/garment.test.ts src/lib/vision/photo-client.test.ts && npm run typecheck`

**Commit:** `Let the photo reader name a colour and a formality`

### 5. The item form, the item card, and the single-item action

**Files:** `src/lib/style.ts` (swatch map), `src/lib/actions/clothing.ts`,
`src/components/wardrobe/style-fields.tsx` (new),
`src/components/wardrobe/clothing-form-dialog.tsx`,
`src/components/wardrobe/wardrobe-manager.tsx`, their tests.

**Change:**

1. `COLOR_SWATCHES: Record<ClothingColor, string>` in `style.ts`, plain hex values with
   no dependency on the app's semantic colours. White gets a border in the chip.
2. Action: `readForm` reads both fields with `|| undefined`; `parseForm` writes
   `color: parsed.data.color ?? null` and the same for formality, so create and update
   share one path. The existing field-error map needs no change.
3. Extract the two selects into `StyleFields` (`style-fields.tsx`), with props
   `{ idPrefix, color, formality, onChange }`. It owns the options, the "Not set" first
   option, the 16 px swatch chip, the labels "Colour" and "Formality", and the helper
   "Optional. The photo reader fills these when it can see them." Step 6 reuses it.
4. Form dialog: keep `color` and `formality` in state, prefill from `item`, and render a
   "Style" fieldset between the type row and the descriptors, using `StyleFields`.
   `applyDraft` sets both from the draft, so a photo with no formality clears the field to
   "Not set" rather than keeping a stale pick.
5. Card: keep the type line, and add a second line under it:
   `Olive · Smart casual`, or one of them, or nothing when neither is set. The type line
   must not change. Search text adds both labels, so "olive" and "smart" find the item.

**Tests:**

- `actions/clothing.test.ts`: create and update persist both values; `""` becomes null;
  `"denim"` returns a `fieldErrors.color`; a form that sends neither still saves.
- `clothing-form-dialog.test.ts`: both selects render with "Not set"; an edit prefills;
  submit sends the chosen values; the colour chip changes with the value.
- `wardrobe-manager.test.ts`: the meta line shows the pair, one value, and nothing; the
  search finds an item by colour and by formality.
- `StyleFields` gets no separate test: the form dialog test covers its options and the
  import test exercises the same control.

**Verify:** `npx vitest run src/lib/actions/clothing.test.ts src/components/wardrobe/clothing-form-dialog.test.ts src/components/wardrobe/wardrobe-manager.test.ts && npm run typecheck && npm run lint`

**Commit:** `Set a colour and a formality in the item form`

### 6. The folder import carries both facts

**Files:** `src/lib/actions/clothing.ts`,
`src/components/wardrobe/wardrobe-import-dialog.tsx`, their tests.

**Change:**

1. `WardrobeImportEntry` gains optional `color` and `formality` strings.
2. `createClothingItems` passes each field as `value.color || undefined` (so a missing
   or empty value never reaches the enum), writes the parsed values on the row, and
   marks the index invalid for an off-list value, exactly like a bad type.
3. Review pane: reuse `StyleFields` under Type and above the descriptors, with its own
   id prefix. A change goes through `updateDraft`, which already clears "checked".
4. `save()` sends both values in the entry payload.

**Tests:**

- `actions/clothing.test.ts`: a batch entry with both values persists them; one bad value
  returns its index in `invalid` and writes nothing.
- `wardrobe-import-dialog.test.ts`: drafts prefill the selects; changing a select sends
  the new value and clears the checked state; the save payload carries both.

**Verify:** `npx vitest run src/lib/actions/clothing.test.ts src/components/wardrobe/wardrobe-import-dialog.test.ts && npm run typecheck`

**Commit:** `Carry style facts through a folder import`

### 7. Docs, full check, deploy order

**Files:** `README.md`, `docs/improvements/2026-12-11/findings.md`.

**Change:**

1. README feature list gains one bullet: an item's colour and formality, and the reason
   line that uses them. The env table and setup steps do not change.
2. `findings.md`: replace the closing "the discovery half did not run" note with one line
   pointing at the design and this plan, so the pass reads as finished.
3. Run the full gate in one command, and echo each status:
   `npm run typecheck && npm run lint && npm test && npm run build`.
4. Deploy: `npm run db:migrate` first, then the code. Check both columns exist before the
   deploy. Rollback is the code revert; the columns can stay, unused.

**Commit:** `Document the style facts a wardrobe now keeps`

## What must not happen

- No style filter, no hiding, no style warning, no new `missing` entry.
- No style score on the card; the reason sentence is the only new copy there.
- No custom listbox, no per-option swatch, no free-text style note.
- No style term inside `scoreCandidate`, no second `styleFit` call per candidate.
- No palette extraction, no pairs table, no occasion presets.

## Risks during the build

- **Fixture churn.** Required nullable fields make every hand-built `ClothingItem` and
  `GarmentDraft` fail typecheck. That is the point: fix the local helpers once per file,
  not with optional fields.
- **The reason order.** Style goes last, after the weather fallback. A test asserts it, so
  a later reorder cannot silently promote style above weather.
- **The clamp.** If the tie-break test and the invariant test disagree, the weights are
  wrong, not the tests. Do not move the clamp to make a fixture pass.
- **Deploy order.** The read selects the new columns, so a deploy before the migration is
  a 500 on every wardrobe and forecast page.
