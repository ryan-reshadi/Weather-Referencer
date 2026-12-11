# End the import read loop when it is stopped

**Status:** implemented · **Severity:** S2 · **Confidence:** confirmed · **Effort:** S

## Problem

In the folder import, "Stop reading" ended the review but not the run. The
dialog's read lock stayed set until the abandoned request settled — up to the
30-second browser timeout. During that window the picker did nothing: choosing
another folder produced no photos and no message, so the only feedback was a
dialog that ignored the click.

Worse, the run itself was tracked by one boolean. If the lock had been released
without more, the old loop would have woken after the new import started,
marked the new photos "Not read yet. Try again tomorrow." and moved the review
on before they were read.

## Evidence

- `src/components/wardrobe/wardrobe-import-dialog.tsx`: `startImport` returned
  early when `runningRef.current` was true; `stopReading` set `cancelledRef`
  but never cleared `runningRef`; both refs were shared by every run.
- Repro: import two photos, press "Stop reading" before the first answer
  arrives, remove the stopped card (or use "Start over"), then choose a folder.
  Nothing happens until the abandoned request times out.

## Desired behaviour

A stop releases the picker immediately. A later start is the only run that may
touch the review. An answer from a stopped run is ignored without an error.

## Approach

Give each run a number and retire it on stop, on unmount, or when the next run
starts. Every state write after an `await` checks that its run is still the
current one. One token replaced both `cancelledRef` and the lock-release logic,
so there is one place that decides who owns the review. An `AbortController` was
considered, but the photo client already owns its own timeout and the dialog
must keep the stopped photos in the review, so cancelling the request would not
remove the state problem.

## Changes

- `src/components/wardrobe/wardrobe-import-dialog.tsx`: `runIdRef` replaces
  `cancelledRef`; `readAll` captures its run and checks `active()` after each
  await; `stopReading` and the unmount cleanup retire the run and clear
  `runningRef` at once; the tail of `readAll` returns without touching state
  when its run is stale.
- Test: a stopped read with an open request, then a new folder, then the old
  answer arriving late. It asserts the new photo is the one on screen.

## Risks and rollback

The rule is "last start wins", which matches the UI: the picker is only
reachable when no run is active. A photo whose read was abandoned still shows
as "Reading stopped" in the review, as before. Reverting is a local change to
one component.

## Verification

```bash
npx vitest run src/components/wardrobe/wardrobe-import-dialog.test.ts
npm run typecheck && npm run lint
```

The new test fails before the change because the second folder never starts
reading. The existing "leaves no card reading after the reader is stopped" test
must keep passing.

## Out of scope

- Aborting the in-flight HTTP request when the visitor stops.
- Resuming an import in a later session.
