# Photo estimates for wardrobe entries — Design

## Intent

Let someone add a wardrobe piece by photographing it. The photo produces a
*draft* — name, type, descriptors, description — that the existing form shows
for review. Nothing is saved without a person confirming it.

The point is not catalog-grade tagging. It is removing the blank form: most of
the friction in adding a piece is remembering which descriptors apply and
writing a sentence about the fabric.

## Why this fits the existing model

`src/lib/recommendation/attributes.ts` derives warmth, rain, wind and
breathability from item type, descriptor keywords and description keywords. So
a photo never needs to estimate comfort numbers. It only has to fill text
fields the deterministic engine already reads. The recommendation engine,
scoring and the database schema are untouched.

## Goals

- Read a single garment photo into a draft inside the app's own vocabularies:
  the 25 real `CLOTHING_TYPES` and the 19 `DESCRIPTOR_PRESETS`.
- Prefill the existing "Add a piece" dialog; keep every field editable.
- Never save on its own, never invent a garment, never store the image.
- Fail in plain words, in the form, without losing what the user has typed.

## Non-goals

- Photos stored, displayed, or attached to wardrobe rows.
- Multi-garment detection, background removal, colour palettes, visual search.
- Estimating warmth/rain/wind/breathability directly from pixels.
- A per-user quota table, billing, or model fallback chains.
- Photo capture while editing an existing piece.

## Constraints

- **Free to maintain.** Gemini's free tier is standing (no card, no end date)
  and lists image input as free of charge. The free tier's quota is unpublished
  and reported at roughly 20 requests/day for 2.5 Flash and ~500 for Flash-Lite.
- **Free-tier data use.** Outside the EEA, Switzerland and the UK, Google uses
  unpaid-quota content to improve its products, and human reviewers may read it.
  Photos are user-submitted clothing images; the paid tier (~$0.0003/item) is
  the escape hatch if that becomes unacceptable.
- **Model ids move.** 2.5 models are being restricted to existing users, so the
  model is an env var (`GEMINI_MODEL`), never hardcoded at a call site.
- **Payload size.** Server Actions cap requests at 1MB; phone photos are 3–8MB.
  Downscale in the browser to ≤1024px JPEG instead of raising the cap.
- **Accuracy.** Coarse type is strong (roughly 87–95% in the literature);
  fabric and weatherproofing are not (material F1 around 43–63%, and annotators
  themselves find still-image material estimation unreliable).

## Approaches considered

1. **Vision model with a schema pinned to the app's enums — chosen.** Output
   shape matches the form; one module; no new dependencies; free at this scale.
2. Dedicated fashion-tagging API (Ximilar). Better pattern/colour vocabulary,
   but needs a mapping layer from hundreds of catalog tags down to 16 physical
   descriptors, costs from €59/month, and still cannot see waterproofing.
3. On-device CLIP in the browser. Private and keyless, but ~21% F1 on
   fine-grained attributes, a large model download, and a new client dependency.

## Design

- `src/lib/vision/garment.ts` — the instruction, the Gemini OpenAPI-subset
  response schema, `toGarmentDraft()` narrowing, and `analyzeGarmentImage()`
  behind an injectable `GarmentFetcher`.
- `src/lib/vision/analyze-route.ts` — the authenticated handler, body
  validation, and the failure → status/message table. `createAnalyzeHandler()`
  takes an injectable analyzer.
- `src/app/api/wardrobe/analyze/route.ts` — wiring only.
- `src/lib/vision/photo-client.ts` — browser downscale + the POST, returning
  either a draft or a message written for the form.
- `clothing-form-dialog.tsx` — a photo drop zone in create mode, a "Reading the
  garment…" state, an alert on failure, and `applyDraft()`.

### A visible cue instead of an empty draft

Dark jackets and trench coats came back with no descriptors, which leaves the
engine on the type's base numbers alone. The instruction now asks first for the
cues a camera can actually judge — fit, bulk and sleeve length — and the dialog
shows a `role="status"` note when a draft still arrives with none, so the person
knows to add the tags by hand. Nothing is filled in for them, and nothing saves.

### Trust boundary

The model's reply is untrusted. `toGarmentDraft()` accepts only types and
descriptors in the app's own sets, rejects `other`, requires a real name, and
caps every field at the form's limits. Anything else is a draft failure, never a
row.

### Failure handling

Every failure is a sentence the user can act on, rendered in a `role="alert"`
inside the dialog, with the form still usable:

| Failure | Status | Message |
| --- | --- | --- |
| not configured | 503 | Photo reading isn't set up yet. Add this piece by hand. |
| rate limited | 429 | Too many photo reads for today. Add this piece by hand, or try again tomorrow. |
| provider error | 502 | We couldn't read that photo. Add this piece by hand. |
| unreadable | 422 | No clear garment in that photo. Try another shot, or add it by hand. |
| bad/oversized body | 400/413 | That photo didn't come through. / That photo is too large. |

## Testing

No test may reach the network: the fetcher and the analyzer are both injected,
and the dialog test mocks the photo client. Coverage:

- Schema mapping: off-vocabulary types and descriptors dropped, `other`
  rejected, empty name → unreadable, whitespace collapse, field caps, and a
  draft that `profileItem()` can actually profile.
- Provider seam: request shape (model, key header, inline data, temperature 0,
  response schema), 429 mapping, non-2xx mapping, transport throw, malformed
  JSON, empty candidates.
- Endpoint: 401, bad/oversized bodies, success + `private, no-store`, every
  failure message, analyzer throw, 405 on other methods.
- Dialog: prefill, error alert, undecodable photo, in-flight state, and no photo
  control in edit mode.

## Open items

- The first live call needs a real `GEMINI_API_KEY` to confirm the account's
  available model id and that free-tier image input is accepted.
