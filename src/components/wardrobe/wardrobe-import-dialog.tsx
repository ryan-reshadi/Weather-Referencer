"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCheck,
  FolderUp,
  ImageOff,
  Images,
  Info,
  LoaderCircle,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  CATEGORY_BY_TYPE,
  CATEGORY_LABELS,
  DESCRIPTOR_PRESETS,
  DESCRIPTOR_SET,
  TYPES_BY_CATEGORY,
  TYPE_LABELS,
  type ClothingType,
} from "@/lib/clothing";
import {
  createClothingItems,
  type WardrobeImportEntry,
} from "@/lib/actions/clothing";
import { profileItem } from "@/lib/recommendation/attributes";
import { StyleFields } from "@/components/wardrobe/style-fields";
import type { GarmentDraft } from "@/lib/vision/contract";
import {
  preparePhoto,
  requestGarmentDraft,
} from "@/lib/vision/photo-client";
import {
  MAX_IMPORT_PHOTOS,
  nextUncheckedIndex,
  planImportPhotos,
  summarizeImport,
  type ImportStatus,
} from "@/lib/wardrobe/bulk-import";

type Phase = "pick" | "reading" | "review" | "done";

type ImportItem = {
  key: string;
  fileName: string;
  previewUrl: string;
  status: ImportStatus;
  error: string;
  checked: boolean;
  draft: GarmentDraft | null;
};

type Notice = { text: string; tone: "info" | "warning" };

const MAX_DESCRIPTORS = 8;

const IMAGE_ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";

const NO_PHOTOS =
  "No JPG, PNG, or WebP photos in that folder. Photos from most phones work.";

const UNREADABLE_FALLBACK =
  "We couldn't read that photo. Remove it, or add this piece by hand.";

const STOP_NOTE =
  "The photos already read are ready to check; the rest can wait.";

const IMPORT_FAILED = "Those pieces could not be added. Try again.";

function statusLine(item: ImportItem) {
  switch (item.status) {
    case "queued":
      return "Waiting";
    case "reading":
      return "Reading…";
    case "error":
      return "Couldn't read";
    default:
      return item.checked ? "Checked" : "Needs a look";
  }
}

export function WardrobeImportDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const reviewScrollRef = useRef<HTMLDivElement>(null);
  const paneScrollRef = useRef<HTMLDivElement>(null);
  const filesRef = useRef(new Map<string, File>());
  const previewsRef = useRef(new Set<string>());
  const nextKeyRef = useRef(0);
  /** The run that owns the read loop: a new start or a stop retires it. */
  const runIdRef = useRef(0);
  const runningRef = useRef(false);
  const router = useRouter();
  const titleId = useId();
  const descriptionId = useId();

  const [phase, setPhase] = useState<Phase>("pick");
  const [items, setItems] = useState<ImportItem[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [tagError, setTagError] = useState("");
  const [customTag, setCustomTag] = useState("");
  const [askUnchecked, setAskUnchecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [added, setAdded] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();

    // The Map and Set are never replaced, only emptied, so this handle stays
    // current for the whole life of the dialog.
    const previews = previewsRef.current;
    const files = filesRef.current;

    return () => {
      // Retiring the run keeps a late answer from touching a closed dialog.
      runIdRef.current += 1;
      runningRef.current = false;
      for (const url of previews) URL.revokeObjectURL(url);
      previews.clear();
      files.clear();
    };
  }, []);

  const summary = useMemo(() => summarizeImport(items), [items]);

  const ready = useMemo(
    () => items.filter((item) => item.status === "ready" && item.draft),
    [items],
  );

  const unchecked = summary.ready - summary.checked;

  // A photo removed by hand must not leave the pane blank when another is ready.
  const selected =
    items.find((item) => item.key === selectedKey) ??
    items.find((item) => item.status === "ready") ??
    items[0] ??
    null;

  const selectedId = selected?.key ?? null;

  // A new piece starts at its photo, not at the last piece's scroll depth.
  useEffect(() => {
    if (phase !== "review") return;

    // Both panes are scroll containers, and only one of them scrolls at a
    // given width. Resetting the unused one costs nothing.
    if (reviewScrollRef.current) reviewScrollRef.current.scrollTop = 0;
    if (paneScrollRef.current) paneScrollRef.current.scrollTop = 0;

    // A phone shows about one and a half cards, so the strip must follow the
    // piece that "Looks right" moved to.
    const active = reviewScrollRef.current?.querySelector<HTMLElement>(
      'aside [aria-current="true"]',
    );
    active?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [phase, selectedId]);

  function selectItem(key: string | null) {
    setSelectedKey(key);
    setTagError("");
    setCustomTag("");
    setSaveError("");
    setAskUnchecked(false);
  }

  function startImport(list: readonly File[] | null) {
    if (!list || runningRef.current) return;

    const plan = planImportPhotos(list);

    if (plan.photos.length === 0) {
      setNotice({ text: NO_PHOTOS, tone: "info" });
      return;
    }

    const created: ImportItem[] = plan.photos.map((file) => {
      const key = `${nextKeyRef.current++}`;
      const previewUrl = URL.createObjectURL(file);

      filesRef.current.set(key, file);
      previewsRef.current.add(previewUrl);

      return {
        key,
        fileName: file.name,
        previewUrl,
        status: "queued",
        error: "",
        checked: false,
        draft: null,
      };
    });

    const notes: string[] = [];

    if (plan.skipped > 0) {
      notes.push(
        `${plan.skipped} ${plan.skipped === 1 ? "file was" : "files were"} not a JPG, PNG, or WebP, so ${plan.skipped === 1 ? "it was" : "they were"} left out.`,
      );
    }
    if (plan.overflow > 0) {
      notes.push(
        `We read the first ${MAX_IMPORT_PHOTOS} photos. Start another import for the rest.`,
      );
    }

    setItems(created);
    setSelectedKey(null);
    setNotice(notes.length > 0 ? { text: notes.join(" "), tone: "info" } : null);
    setSaveError("");
    setTagError("");
    setCustomTag("");
    setAskUnchecked(false);
    setPhase("reading");
    void readAll(created);
  }

  /** One request at a time: progress stays honest and the daily quota is never overshot. */
  async function readAll(queue: ImportItem[]) {
    // Each run owns a number, so a stopped run can never write into the review
    // of the one that replaced it.
    const run = ++runIdRef.current;
    const active = () => runIdRef.current === run;

    runningRef.current = true;

    for (const item of queue) {
      if (!active()) break;

      const file = filesRef.current.get(item.key);
      if (!file) continue;

      setItems((current) =>
        current.map((entry) =>
          entry.key === item.key ? { ...entry, status: "reading" } : entry,
        ),
      );

      try {
        const photo = await preparePhoto(file);
        if (!active()) break;

        const result = await requestGarmentDraft(photo);
        if (!active()) break;

        if (!result.ok) {
          setItems((current) =>
            current.map((entry) =>
              entry.key === item.key
                ? { ...entry, status: "error", error: result.error }
                : entry,
            ),
          );

          if (result.rateLimited) {
            // Keep the server's own words: a shared-capacity stop is not the
            // same event as this account running out for the day.
            setNotice({
              text: `${result.error} ${STOP_NOTE}`,
              tone: "warning",
            });
            break;
          }

          continue;
        }

        setItems((current) =>
          current.map((entry) =>
            entry.key === item.key
              ? { ...entry, status: "ready", draft: result.draft }
              : entry,
          ),
        );
      } catch {
        if (!active()) break;

        setItems((current) =>
          current.map((entry) =>
            entry.key === item.key
              ? { ...entry, status: "error", error: UNREADABLE_FALLBACK }
              : entry,
          ),
        );
      }
    }

    if (!active()) return;

    runningRef.current = false;

    // Nothing after the stop gets read, so say so instead of leaving cards
    // waiting forever. The photos already read stay in the review.
    setItems((current) =>
      current.map((entry) =>
        entry.status === "queued"
          ? { ...entry, status: "error", error: "Not read yet. Try again tomorrow." }
          : entry,
      ),
    );
    setPhase((current) => (current === "reading" ? "review" : current));
  }

  function stopReading() {
    if (!runningRef.current) return;

    // Release the lock now instead of waiting for the abandoned request: the
    // picker has to work again as soon as the stop is acknowledged.
    runIdRef.current += 1;
    runningRef.current = false;

    // The photo in flight is abandoned, so it reads as stopped too.
    setItems((current) =>
      current.map((entry) =>
        entry.status === "queued" || entry.status === "reading"
          ? { ...entry, status: "error", error: "Reading stopped." }
          : entry,
      ),
    );
    setPhase("review");
  }

  function updateDraft(key: string, patch: Partial<GarmentDraft>) {
    setAskUnchecked(false);
    setItems((current) =>
      current.map((item) => {
        if (item.key !== key || !item.draft) return item;

        // Any edit makes the photo's answer unconfirmed again.
        return {
          ...item,
          checked: false,
          draft: { ...item.draft, ...patch },
        };
      }),
    );
  }

  function toggleDescriptor(key: string, descriptor: string) {
    const item = items.find((entry) => entry.key === key);
    if (!item?.draft) return;

    const chosen = item.draft.descriptors.includes(descriptor);

    if (!chosen && item.draft.descriptors.length >= MAX_DESCRIPTORS) {
      setTagError(`Use up to ${MAX_DESCRIPTORS} descriptors.`);
      return;
    }

    setTagError("");
    updateDraft(key, {
      descriptors: chosen
        ? item.draft.descriptors.filter((value) => value !== descriptor)
        : [...item.draft.descriptors, descriptor],
    });
  }

  function addCustomTag(key: string) {
    const item = items.find((entry) => entry.key === key);
    if (!item?.draft) return;

    const tag = customTag.trim().toLowerCase().replace(/\s+/g, " ");

    if (!tag) return;
    if (tag.length > 24) {
      setTagError("Keep custom tags under 24 characters.");
      return;
    }
    if (item.draft.descriptors.includes(tag)) {
      setTagError("That descriptor is already selected.");
      return;
    }
    if (item.draft.descriptors.length >= MAX_DESCRIPTORS) {
      setTagError(`Use up to ${MAX_DESCRIPTORS} descriptors.`);
      return;
    }

    setCustomTag("");
    setTagError("");
    updateDraft(key, { descriptors: [...item.draft.descriptors, tag] });
  }

  function markChecked(key: string, checked: boolean) {
    const index = items.findIndex((item) => item.key === key);

    setAskUnchecked(false);
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, checked } : item)),
    );

    if (!checked) return;

    const next = nextUncheckedIndex(items, index);
    if (next >= 0) selectItem(items[next].key);
  }

  function removeItem(key: string) {
    const index = items.findIndex((item) => item.key === key);
    const remaining = items.filter((item) => item.key !== key);

    filesRef.current.delete(key);
    setItems(remaining);
    selectItem(remaining[Math.min(index, remaining.length - 1)]?.key ?? null);
    setAskUnchecked(false);
  }

  function resetImport() {
    for (const url of previewsRef.current) URL.revokeObjectURL(url);
    previewsRef.current.clear();
    filesRef.current.clear();

    setItems([]);
    setSelectedKey(null);
    setNotice(null);
    setTagError("");
    setCustomTag("");
    setAskUnchecked(false);
    setSaveError("");
    setPhase("pick");
  }

  function beginSave() {
    if (saving || ready.length === 0) return;

    const unnamed = ready.find((item) => !item.draft?.name.trim());

    if (unnamed) {
      // Select first: the helper clears the last piece's tag state, and this
      // message must stay.
      selectItem(unnamed.key);
      setSaveError("Give every piece a name before adding them.");
      return;
    }

    setSaveError("");

    // The check is the point of the review, so unchecked pieces need a yes.
    if (summary.checked < summary.ready) {
      setAskUnchecked(true);
      return;
    }

    void save();
  }

  async function save() {
    if (saving || ready.length === 0) return;

    setAskUnchecked(false);
    setSaving(true);
    setSaveError("");

    const entries: WardrobeImportEntry[] = ready.map((item) => ({
      name: item.draft?.name.trim() ?? "",
      type: item.draft?.type ?? "other",
      color: item.draft?.color ?? "",
      formality: item.draft?.formality ?? "",
      descriptors: item.draft?.descriptors ?? [],
      description: item.draft?.description.trim() ?? "",
    }));

    try {
      const result = await createClothingItems(entries);

      if (!result.ok) {
        const failedKey = (result.invalid ?? [])
          .map((index) => ready[index]?.key)
          .find((key): key is string => Boolean(key));

        // Select first: that helper clears old messages, and this one must stay.
        if (failedKey) selectItem(failedKey);
        setSaveError(result.message ?? IMPORT_FAILED);
        return;
      }

      setAdded(result.added ?? entries.length);
      setPhase("done");
      router.refresh();
    } catch {
      setSaveError(IMPORT_FAILED);
    } finally {
      setSaving(false);
    }
  }

  function changeType(value: string) {
    if (!selected) return;

    updateDraft(selected.key, { type: value as ClothingType });
  }

  function renderPick() {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
        {notice && <NoticeBox notice={notice} />}

        <div className="surface-flat p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-paper text-ink-soft">
              <FolderUp aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-lg font-semibold tracking-[-0.02em]">
                One screenshot or photo per piece
              </h3>
              <p className="mt-1.5 max-w-xl text-sm leading-6 text-ink-soft">
                Screenshots from a shopping app and photos from your camera roll
                both work. Pick a folder and we read each garment. Nothing is
                saved until you check it.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <label
              htmlFor="import-folder"
              className="pressable peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-deep inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-paper hover:bg-sky-deep"
            >
              <FolderUp aria-hidden="true" className="size-4" />
              Choose a folder
            </label>
            <input
              id="import-folder"
              type="file"
              multiple
              accept={IMAGE_ACCEPT}
              className="peer sr-only"
              onChange={(event) => {
                // Copy first: clearing the input also empties its live FileList.
                const files = Array.from(event.target.files ?? []);
                // Reset so the same folder can be picked again after a stop.
                event.target.value = "";
                startImport(files);
              }}
              // React types do not know the folder picker; browsers do.
              {...({ webkitdirectory: "" } as Record<string, string>)}
            />

            <label
              htmlFor="import-photos"
              className="pressable peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-deep inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-line bg-paper px-5 py-3 text-sm font-semibold text-ink-soft hover:border-line-strong hover:bg-paper-deep hover:text-ink"
            >
              <Images aria-hidden="true" className="size-4" />
              Choose photos
            </label>
            <input
              id="import-photos"
              type="file"
              multiple
              accept={IMAGE_ACCEPT}
              className="peer sr-only"
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = "";
                startImport(files);
              }}
            />
          </div>

          <p className="mt-3 text-xs leading-5 text-ink-faint">
            JPG, PNG, or WebP. Up to {MAX_IMPORT_PHOTOS} photos at a time, and
            each photo uses one of your {MAX_IMPORT_PHOTOS} daily photo reads. On
            a phone, choose photos instead of a folder.
          </p>
        </div>

        <ol className="mt-5 grid gap-2.5 text-sm text-ink-soft sm:grid-cols-3">
          {[
            ["1", "Pick the folder", "One garment in each shot."],
            ["2", "Check the tags", "Fix anything the photo got wrong."],
            ["3", "Add them all", "The whole folder lands in one go."],
          ].map(([step, title, text]) => (
            <li
              key={step}
              className="rounded-2xl border border-line bg-paper px-4 py-3.5"
            >
              <span className="numeric text-[0.65rem] font-bold tracking-[0.15em] text-ink-faint">
                0{step}
              </span>
              <p className="mt-1 text-sm font-semibold text-ink">{title}</p>
              <p className="mt-0.5 text-xs leading-5 text-ink-faint">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  function renderReading() {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
        {notice && <NoticeBox notice={notice} />}

        <div className="flex items-center justify-between gap-3">
          <p role="status" aria-live="polite" className="text-sm font-semibold">
            Reading photo {Math.min(summary.read + 1, summary.total)} of{" "}
            {summary.total}…
          </p>
          <button
            type="button"
            onClick={stopReading}
            className="pressable rounded-full border border-line px-4 py-2 text-xs font-semibold text-ink-soft hover:border-line-strong hover:bg-paper-deep hover:text-ink"
          >
            Stop reading
          </button>
        </div>

        <div
          role="progressbar"
          aria-label="Photo reading progress"
          aria-valuemin={0}
          aria-valuemax={summary.total}
          aria-valuenow={summary.read}
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-paper-deep"
        >
          <div
            className="h-full rounded-full bg-sky transition-[width] duration-300"
            style={{
              width: `${(summary.read / Math.max(1, summary.total)) * 100}%`,
            }}
          />
        </div>

        <ul className="mt-5 grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
          {items.map((item) => (
            <li
              key={item.key}
              className="overflow-hidden rounded-xl border border-line bg-paper"
            >
              <div className="relative aspect-square">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.previewUrl}
                  alt=""
                  className="size-full object-cover"
                />
                {item.status === "reading" && (
                  <span className="absolute inset-0 grid place-items-center bg-paper/70">
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-5 animate-spin text-ink-soft"
                    />
                  </span>
                )}
                {item.status === "ready" && (
                  <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-ink text-paper">
                    <Check aria-hidden="true" className="size-3" />
                  </span>
                )}
                {item.status === "error" && (
                  <span className="absolute inset-0 grid place-items-center bg-paper/80">
                    <ImageOff
                      aria-hidden="true"
                      className="size-5 text-ink-faint"
                    />
                  </span>
                )}
              </div>
              <p className="truncate px-2 py-1.5 text-[0.65rem] text-ink-faint">
                {statusLine(item)}
              </p>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  function renderEmptyReview() {
    return (
      <div className="grid h-full place-items-center py-10 text-center">
        <div>
          <span className="mx-auto grid size-12 place-items-center rounded-full border border-line bg-paper text-ink-faint">
            <ImageOff aria-hidden="true" className="size-5" />
          </span>
          <p className="mt-4 text-lg font-semibold tracking-[-0.02em]">
            No photos left in this import.
          </p>
          <p className="mt-1.5 text-sm text-ink-soft">
            Pick another folder, or add one piece by hand.
          </p>
          <button
            type="button"
            onClick={resetImport}
            className="pressable mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper hover:bg-sky-deep"
          >
            Choose another folder
          </button>
        </div>
      </div>
    );
  }

  function renderUnreadable(item: ImportItem) {
    return (
      <div className="grid h-full place-items-center py-8 text-center">
        <div className="max-w-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.previewUrl}
            alt=""
            className="mx-auto max-h-44 rounded-xl border border-line bg-paper-deep object-contain"
          />
          <span className="mx-auto mt-4 grid size-10 place-items-center rounded-full border border-line bg-paper text-ink-faint">
            <ImageOff aria-hidden="true" className="size-4" />
          </span>
          <p className="mt-3 text-lg font-semibold tracking-[-0.02em]">
            This photo didn&apos;t give us a garment.
          </p>
          <p className="mt-1.5 text-sm leading-6 text-ink-soft">
            {item.error || UNREADABLE_FALLBACK}
          </p>
          <p className="mt-1 truncate text-xs text-ink-faint">{item.fileName}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => removeItem(item.key)}
              className="pressable inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-xs font-semibold text-ink-soft hover:border-line-strong hover:text-ink"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              Remove this photo
            </button>
            <button
              type="button"
              onClick={resetImport}
              className="pressable rounded-full px-4 py-2 text-xs font-semibold text-ink-faint hover:text-ink"
            >
              Start over
            </button>
          </div>
        </div>
      </div>
    );
  }

  function renderEditor(item: ImportItem, draft: GarmentDraft) {
    const category = CATEGORY_BY_TYPE[draft.type];
    const customDescriptors = draft.descriptors.filter(
      (descriptor) => !DESCRIPTOR_SET.has(descriptor),
    );
    // The same read the wardrobe card shows, so a check is about the match.
    const profile = profileItem({
      id: item.key,
      name: draft.name,
      type: draft.type,
      category,
      color: draft.color,
      formality: draft.formality,
      descriptors: draft.descriptors,
      description: draft.description,
    });

    return (
      <div className="grid gap-5 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.previewUrl}
            alt={`The garment in ${item.fileName}`}
            className="max-h-72 w-full rounded-2xl border border-line bg-paper-deep object-contain sm:max-h-80"
          />
          <p className="mt-2 truncate text-xs text-ink-faint">{item.fileName}</p>
          <p className="mt-1 text-[0.7rem] leading-5 text-ink-faint">
            Compare the tags to the photo. The weather match uses them.
          </p>
        </div>

        <div>
          <div>
            <label htmlFor="import-name" className="text-sm font-semibold">
              Name
            </label>
            <input
              id="import-name"
              value={draft.name}
              onChange={(event) =>
                updateDraft(item.key, { name: event.target.value })
              }
              maxLength={80}
              aria-invalid={!draft.name.trim()}
              aria-describedby={
                !draft.name.trim() ? "import-name-error" : undefined
              }
              className="mt-1.5 h-11 w-full rounded-xl border border-line bg-paper px-3.5 text-sm text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
            />
            {!draft.name.trim() && (
              <p id="import-name-error" className="mt-1.5 text-xs text-danger">
                Give this piece a name.
              </p>
            )}
          </div>

          <div className="mt-3.5">
            <label htmlFor="import-type" className="text-sm font-semibold">
              Type
            </label>
            <select
              id="import-type"
              value={draft.type}
              onChange={(event) => changeType(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-line bg-paper px-3.5 text-sm text-ink focus:border-line-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {TYPES_BY_CATEGORY.map((group) => (
                <optgroup key={group.category} label={group.label}>
                  {group.types.map((option) => (
                    <option key={option} value={option}>
                      {TYPE_LABELS[option]}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-ink-faint">
              Filed under{" "}
              <span className="font-semibold text-ink-soft">
                {CATEGORY_LABELS[category]}
              </span>
              .
            </p>
          </div>

          <fieldset className="mt-3.5">
            <legend className="text-sm font-semibold">Style</legend>
            <StyleFields
              idPrefix="import-style"
              color={draft.color}
              formality={draft.formality}
              onChange={(facts) => updateDraft(item.key, facts)}
            />
          </fieldset>

          <fieldset className="mt-3.5">
            <legend className="text-sm font-semibold">Weather tags</legend>
            <p className="mt-1 text-xs leading-5 text-ink-faint">
              Tap a tag to add or remove it. A photo cannot prove fabric, so
              check these against what you know.
            </p>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {DESCRIPTOR_PRESETS.map((descriptor) => {
                const chosen = draft.descriptors.includes(descriptor);

                return (
                  <button
                    key={descriptor}
                    type="button"
                    aria-pressed={chosen}
                    onClick={() => toggleDescriptor(item.key, descriptor)}
                    className={`pressable inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-medium ${
                      chosen
                        ? "border-ink bg-ink text-paper"
                        : "border-line bg-paper text-ink-soft hover:border-line-strong hover:text-ink"
                    }`}
                  >
                    {chosen && <Check aria-hidden="true" className="size-3" />}
                    {descriptor}
                  </button>
                );
              })}
            </div>

            {customDescriptors.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {customDescriptors.map((descriptor) => (
                  <button
                    key={descriptor}
                    type="button"
                    onClick={() => toggleDescriptor(item.key, descriptor)}
                    className="inline-flex items-center gap-1 rounded-full border border-sky/40 bg-sky/10 px-2.5 py-1.5 text-xs font-medium text-sky-deep"
                  >
                    {descriptor}
                    <X aria-hidden="true" className="size-3" />
                  </button>
                ))}
              </div>
            )}

            <div className="mt-2 flex gap-2">
              <label htmlFor="import-custom-tag" className="sr-only">
                Custom tag
              </label>
              <input
                id="import-custom-tag"
                value={customTag}
                onChange={(event) => setCustomTag(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addCustomTag(item.key);
                  }
                }}
                maxLength={24}
                placeholder="Add a tag the photo missed"
                className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 text-xs text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
              />
              <button
                type="button"
                onClick={() => addCustomTag(item.key)}
                className="pressable inline-flex h-9 items-center gap-1 rounded-xl border border-line px-3 text-xs font-semibold text-ink-soft hover:border-line-strong hover:bg-paper-deep hover:text-ink"
              >
                <Plus aria-hidden="true" className="size-3.5" />
                Add
              </button>
            </div>

            {tagError && (
              <p role="alert" className="mt-2 text-xs text-danger">
                {tagError}
              </p>
            )}

            {draft.descriptors.length === 0 && (
              <p
                role="status"
                className="mt-2 flex items-start gap-2 rounded-xl border border-line bg-paper-deep px-3 py-2 text-xs leading-5 text-ink-soft"
              >
                <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                The photo showed no tags. Add the ones you know so weather
                matching has something to work with.
              </p>
            )}
          </fieldset>

          <div className="mt-3 rounded-xl border border-line bg-paper-deep px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-ink-faint">
              <Sparkles aria-hidden="true" className="size-3.5" />
              <p className="eyebrow">Reads as</p>
            </div>
            {profile.cues.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {profile.cues.slice(0, 4).map((cue) => (
                  <span
                    key={cue}
                    className="rounded-full bg-paper-raised px-2 py-0.5 text-[0.65rem] font-medium text-ink-soft"
                  >
                    {cue}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-[0.7rem] leading-5 text-ink-soft">
                No weather cues yet. Add a tag above, or a line about the
                fabric below.
              </p>
            )}
          </div>

          <div className="mt-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <label
                htmlFor="import-description"
                className="text-sm font-semibold"
              >
                Description
              </label>
              <span className="text-[0.7rem] text-ink-faint">
                {draft.description.length}/500
              </span>
            </div>
            <textarea
              id="import-description"
              value={draft.description}
              onChange={(event) =>
                updateDraft(item.key, { description: event.target.value })
              }
              rows={3}
              maxLength={500}
              className="mt-1.5 w-full resize-y rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm leading-6 text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => markChecked(item.key, !item.checked)}
              aria-pressed={item.checked}
              className={`pressable inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold ${
                item.checked
                  ? "border border-rain/40 bg-rain/10 text-rain"
                  : "bg-ink text-paper hover:bg-sky-deep"
              }`}
            >
              {item.checked ? (
                <CheckCheck aria-hidden="true" className="size-4" />
              ) : (
                <Check aria-hidden="true" className="size-4" />
              )}
              Looks right
            </button>
            <button
              type="button"
              onClick={() => removeItem(item.key)}
              className="pressable inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold text-ink-faint hover:text-danger"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              Remove photo
            </button>
          </div>
        </div>
      </div>
    );
  }

  function renderReview() {
    if (items.length === 0) {
      return (
        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
          {renderEmptyReview()}
        </div>
      );
    }

    return (
      <>
        <div
          ref={reviewScrollRef}
          className="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:overflow-hidden"
        >
          <aside
            aria-label={`${items.length} photos in this import`}
            className="flex gap-2 overflow-x-auto border-b border-line p-3 lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r"
          >
            {items.map((item) => {
              const active = item.key === selected?.key;

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => selectItem(item.key)}
                  aria-current={active ? "true" : undefined}
                  className={`flex w-44 shrink-0 items-center gap-2 rounded-xl border p-2 text-left lg:w-full ${
                    active
                      ? "border-ink bg-paper-deep"
                      : "border-line bg-paper hover:border-line-strong"
                  }`}
                >
                  <span className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-paper-deep">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt=""
                      className="size-full object-cover"
                    />
                    {item.status === "reading" && (
                      <span className="absolute inset-0 grid place-items-center bg-paper/70">
                        <LoaderCircle
                          aria-hidden="true"
                          className="size-3.5 animate-spin text-ink-soft"
                        />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold">
                      {item.draft?.name || item.fileName}
                    </span>
                    <span className="block truncate text-[0.65rem] text-ink-faint">
                      {statusLine(item)}
                    </span>
                  </span>
                  {item.status === "ready" && item.checked && (
                    <CheckCheck
                      aria-hidden="true"
                      className="size-4 shrink-0 text-rain"
                    />
                  )}
                </button>
              );
            })}
          </aside>

          <div
            ref={paneScrollRef}
            className="p-4 sm:p-5 lg:min-h-0 lg:overflow-y-auto"
          >
            {notice && <NoticeBox notice={notice} />}
            {!selected
              ? renderEmptyReview()
              : selected.status === "ready" && selected.draft
                ? renderEditor(selected, selected.draft)
                : renderUnreadable(selected)}
          </div>
        </div>

        <footer className="flex flex-col gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0">
            <p className="text-sm font-semibold">
              {summary.ready} of {summary.total} read
            </p>
            <p className="text-xs text-ink-faint">
              {summary.ready > 0 && summary.checked === summary.ready
                ? "Every piece has your check."
                : `${summary.checked} of ${summary.ready} checked. Fix any tag first.`}
            </p>
          </div>

          <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
            {askUnchecked && (
              <div
                role="alert"
                className="max-w-sm rounded-xl border border-sun/40 bg-sun/10 p-3 text-xs leading-5 text-ink-soft"
              >
                <p className="font-semibold text-ink">
                  {unchecked} {unchecked === 1 ? "piece is" : "pieces are"} not
                  checked yet.
                </p>
                <p>Add them anyway, or go back and check each one.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void save()}
                    className="pressable rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-paper hover:bg-sky-deep"
                  >
                    Add anyway
                  </button>
                  <button
                    type="button"
                    onClick={() => setAskUnchecked(false)}
                    className="pressable rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ink-soft hover:bg-paper-deep hover:text-ink"
                  >
                    Keep checking
                  </button>
                </div>
              </div>
            )}
            {saveError && (
              <p
                role="alert"
                className="max-w-sm text-xs font-medium leading-5 text-danger"
              >
                {saveError}
              </p>
            )}
            <button
              type="button"
              onClick={beginSave}
              disabled={saving || ready.length === 0 || askUnchecked}
              className="pressable inline-flex items-center justify-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper hover:bg-sky-deep disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? (
                <>
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin"
                  />
                  Adding…
                </>
              ) : (
                <>
                  <Plus aria-hidden="true" className="size-4" />
                  Add {ready.length} {ready.length === 1 ? "piece" : "pieces"}
                </>
              )}
            </button>
          </div>
        </footer>
      </>
    );
  }

  function renderDone() {
    return (
      <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto p-8 text-center">
        <div>
          <span className="mx-auto grid size-14 place-items-center rounded-full border border-rain/40 bg-rain/10 text-rain">
            <CheckCheck aria-hidden="true" className="size-7" />
          </span>
          <h3 className="mt-4 text-2xl font-semibold tracking-[-0.04em]">
            Added {added} {added === 1 ? "piece" : "pieces"}.
          </h3>
          <p className="mt-2 max-w-sm text-sm leading-6 text-ink-soft">
            They are in your wardrobe and ready for the forecast. Photos were
            read only — nothing was stored.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="pressable mt-6 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-paper hover:bg-sky-deep"
          >
            Back to wardrobe
          </button>
        </div>
      </div>
    );
  }

  const heading =
    phase === "done" ? "Your pieces are in" : "Add a whole wardrobe";

  const subheading =
    phase === "pick"
      ? "Choose a folder of screenshots. One garment per photo, and one check per garment."
      : phase === "reading"
        ? "We are reading each garment. This takes a few seconds per photo."
        : phase === "review"
          ? "Compare each photo with its tags. Fix what is wrong, then add the lot."
          : "The folder is filed. Your wardrobe is up to date.";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto flex max-h-[92dvh] w-[calc(100vw-2rem)] max-w-5xl flex-col overflow-hidden rounded-3xl border border-line bg-paper-raised p-0 text-ink shadow-soft backdrop:bg-ink/45 backdrop:backdrop-blur-sm"
    >
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <p className="eyebrow text-ink-faint">Folder import</p>
          <h2
            id={titleId}
            className="mt-1.5 text-2xl font-semibold tracking-[-0.04em]"
          >
            {heading}
          </h2>
          <p
            id={descriptionId}
            className="mt-1 max-w-xl text-sm leading-6 text-ink-soft"
          >
            {subheading}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close import"
          className="grid size-10 shrink-0 place-items-center rounded-full border border-line text-ink-soft hover:bg-paper-deep hover:text-ink"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>

      {phase === "pick" && renderPick()}
      {phase === "reading" && renderReading()}
      {phase === "review" && renderReview()}
      {phase === "done" && renderDone()}
    </dialog>
  );
}

function NoticeBox({ notice }: { notice: Notice }) {
  return (
    <p
      role="status"
      className={`mb-4 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-5 ${
        notice.tone === "warning"
          ? "border-sun/40 bg-sun/10 text-ink-soft"
          : "border-line-strong bg-paper-deep text-ink-soft"
      }`}
    >
      {notice.tone === "warning" ? (
        <AlertTriangle
          aria-hidden="true"
          className="mt-0.5 size-3.5 shrink-0 text-sun"
        />
      ) : (
        <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      )}
      {notice.text}
    </p>
  );
}
