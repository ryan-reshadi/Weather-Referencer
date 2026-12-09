# Folder import for the wardrobe — Design

## Intent

Adding a wardrobe one form at a time is the slow part of using the app. Most
people already have a camera roll or a folder of screenshots, one garment per
shot. This feature reads that folder and turns it into wardrobe rows, with one
quick check per garment for the fields a photo cannot prove.

The single-photo form stays as it is. This is the bulk path.

## Flow

1. **Pick.** The user chooses a folder (`webkitdirectory`) or a set of photos.
   Only JPG, PNG and WebP are accepted, and a batch is capped at 20 photos.
   HEIC is left out because the browser cannot decode it for the downscale step.
2. **Read.** Screenshots are downscaled in the browser and sent one at a time to
   the existing `/api/wardrobe/analyze` route. Each card fills in as its answer
   lands, with a progress bar and a stop button. One at a time keeps progress
   honest and never overshoots the daily quota.
3. **Check.** The review shows the photo next to editable name, type, tags and
   description, one garment at a time. The model's answer is a draft, never a
   row. "Looks right" marks the piece and moves to the next unchecked one; any
   edit clears the mark. Tags stay inside the 19 presets the engine reads.
4. **Add.** One Server Action validates the whole batch with the same schema as
   the single form and writes it in one insert. A bad entry rejects the batch
   and names its index, so the review can select that photo. Nothing is saved
   without this step.

## Rules and failure handling

- **Quota.** A photo read costs one of the account's 20 daily reads. The batch
  cap matches that number. When the quota runs out mid-batch, the photos already
  read stay in the review and the rest are marked "Not read yet". The user can
  save what is ready.
- **Unreadable photo.** The card keeps the file, shows the reader's sentence, and
  offers "Remove this photo". A missing garment never blocks the other pieces.
- **Privacy.** The photos are never uploaded for storage. They exist as object
  URLs in the tab and are revoked when the dialog closes.
- **Trust boundary.** Drafts pass through `toGarmentDraft()` in the existing
  analysis route. The bulk action re-validates every field, resolves the
  category from the type, deduplicates and caps descriptors, and scopes every
  row to the signed-in user.

## Files

- `src/lib/wardrobe/bulk-import.ts` — file filter, folder order, batch cap,
  progress counts and the next-unchecked step. Pure, so it is unit tested.
- `src/components/wardrobe/wardrobe-import-dialog.tsx` — the four-step dialog.
- `src/lib/actions/clothing.ts` — `createClothingItems()`.
- `src/lib/vision/photo-client.ts` — a `rateLimited` flag on a failed read, so a
  batch can stop before spending more.
- `src/components/wardrobe/wardrobe-manager.tsx` — entry buttons in the toolbar
  and the empty state.

## Non-goals

- Storing or showing photos on saved wardrobe rows.
- Detecting several garments in one photo.
- Background jobs or resumable imports across sessions.
- Raising the daily photo quota.

## Testing

- Pure rules: format filter, natural folder order, skipped/overflow counts, the
  20-photo cap, progress summary, next-unchecked wrap.
- Dialog: pick, skip notice, read progress, prefill, tag edits, checked state,
  save payload, save failure, quota stop, unreadable photo, eight-tag limit.
- Action: batch insert and user scope, invalid indexes, empty and oversized
  batches, database failure, short write, redirect.
