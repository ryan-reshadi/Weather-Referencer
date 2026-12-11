"use client";

import {
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { AlertTriangle, Camera, Check, Info, Plus, X } from "lucide-react";
import {
  CATEGORY_BY_TYPE,
  CATEGORY_LABELS,
  CLOTHING_CATEGORIES,
  DESCRIPTOR_PRESETS,
  DESCRIPTOR_SET,
  TYPES_BY_CATEGORY,
  TYPE_LABELS,
  type ClothingCategory,
  type ClothingItem,
  type ClothingType,
} from "@/lib/clothing";
import {
  createClothingItem,
  updateClothingItem,
  type ClothingActionState,
} from "@/lib/actions/clothing";
import {
  preparePhoto,
  requestGarmentDraft,
  PHOTO_UNREADABLE,
} from "@/lib/vision/photo-client";
import type { GarmentDraft } from "@/lib/vision/contract";
import type { ClothingColor, Formality } from "@/lib/style";
import { StyleFields } from "@/components/wardrobe/style-fields";

const INITIAL_STATE: ClothingActionState = { ok: false };
const MAX_DESCRIPTORS = 8;

/** A draft can be right about the garment and still carry no tags to score. */
const EMPTY_DESCRIPTORS_NOTICE =
  "The photo didn't show anything we could tag. Add the descriptors you know so weather matching has something to work with.";

function cleanTag(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function ClothingFormDialog({
  item,
  onClose,
}: {
  item: ClothingItem | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [state, formAction, pending] = useActionState(
    item ? updateClothingItem : createClothingItem,
    INITIAL_STATE,
  );
  const [name, setName] = useState(item?.name ?? "");
  const [type, setType] = useState<ClothingType>(item?.type ?? "t-shirt");
  const [category, setCategory] = useState<ClothingCategory>(
    item?.category ?? CATEGORY_BY_TYPE["t-shirt"],
  );
  const [color, setColor] = useState<ClothingColor | null>(item?.color ?? null);
  const [formality, setFormality] = useState<Formality | null>(
    item?.formality ?? null,
  );
  const [descriptors, setDescriptors] = useState(item?.descriptors ?? []);
  const [description, setDescription] = useState(item?.description ?? "");
  const [customTag, setCustomTag] = useState("");
  const [tagError, setTagError] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [descriptorNotice, setDescriptorNotice] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const timer = window.setTimeout(() => nameRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (state.ok) onClose();
  }, [state.ok, onClose]);

  function toggleDescriptor(descriptor: string) {
    setTagError("");
    setDescriptorNotice("");

    if (descriptors.includes(descriptor)) {
      setDescriptors(descriptors.filter((value) => value !== descriptor));
      return;
    }

    if (descriptors.length >= MAX_DESCRIPTORS) {
      setTagError(`Use up to ${MAX_DESCRIPTORS} descriptors.`);
      return;
    }

    setDescriptors([...descriptors, descriptor]);
  }

  function addCustomTag() {
    const tag = cleanTag(customTag);

    if (!tag) return;
    if (tag.length > 24) {
      setTagError("Keep custom tags under 24 characters.");
      return;
    }
    if (descriptors.includes(tag)) {
      setTagError("That descriptor is already selected.");
      return;
    }
    if (descriptors.length >= MAX_DESCRIPTORS) {
      setTagError(`Use up to ${MAX_DESCRIPTORS} descriptors.`);
      return;
    }

    setDescriptors((current) => [...current, tag]);
    setCustomTag("");
    setTagError("");
    setDescriptorNotice("");
  }

  function changeType(next: ClothingType) {
    setType(next);
    if (next !== "other") {
      setCategory(CATEGORY_BY_TYPE[next]);
    }
  }

  async function readPhoto(file: File) {
    if (photoBusy) return;

    setPhotoBusy(true);
    setPhotoError("");

    try {
      const photo = await preparePhoto(file);
      const result = await requestGarmentDraft(photo);

      if (!result.ok) {
        setPhotoError(result.error);
        return;
      }

      applyDraft(result.draft);
    } catch {
      setPhotoError(PHOTO_UNREADABLE);
    } finally {
      setPhotoBusy(false);
    }
  }

  /** A starting point only: everything stays editable until the form is saved. */
  function applyDraft(draft: GarmentDraft) {
    setName(draft.name);
    setType(draft.type);
    setCategory(CATEGORY_BY_TYPE[draft.type]);
    setColor(draft.color);
    setFormality(draft.formality);
    setDescriptors(draft.descriptors);
    setDescription(draft.description);
    setTagError("");
    setDescriptorNotice(
      draft.descriptors.length === 0 ? EMPTY_DESCRIPTORS_NOTICE : "",
    );
    nameRef.current?.focus();
  }

  const nameError = state.fieldErrors?.name;
  const typeError = state.fieldErrors?.type;
  const categoryError = state.fieldErrors?.category;
  const colorError = state.fieldErrors?.color;
  const formalityError = state.fieldErrors?.formality;
  const descriptorError = state.fieldErrors?.descriptors;
  const descriptionError = state.fieldErrors?.description;
  const customDescriptors = descriptors.filter(
    (descriptor) => !DESCRIPTOR_SET.has(descriptor),
  );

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
      className="m-auto max-h-[92dvh] w-[calc(100vw-2rem)] max-w-2xl overflow-y-auto rounded-3xl border border-line bg-paper-raised p-0 text-ink shadow-soft backdrop:bg-ink/45 backdrop:backdrop-blur-sm"
    >
      <form action={formAction} className="p-5 sm:p-7">
        {item && <input type="hidden" name="id" value={item.id} />}

        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow text-ink-faint">
              {item ? "Edit wardrobe item" : "New wardrobe item"}
            </p>
            <h2
              id={titleId}
              className="mt-2 text-2xl font-semibold tracking-[-0.04em]"
            >
              {item ? "Update this piece" : "Add a piece"}
            </h2>
            <p
              id={descriptionId}
              className="mt-2 max-w-md text-sm leading-6 text-ink-soft"
            >
              Describe the fabric and fit once. The recommendation engine uses
              these details when matching the weather.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="grid size-10 shrink-0 place-items-center rounded-full border border-line text-ink-soft hover:bg-paper-deep hover:text-ink"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>

        {!state.ok && state.message && (
          <p
            role="alert"
            className="mt-5 flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger"
          >
            <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {state.message}
          </p>
        )}

        {!item && (
          <div className="mt-5">
            <input
              id="item-photo"
              type="file"
              accept="image/*"
              disabled={photoBusy}
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                // Reset so the same photo can be picked again after an error.
                event.target.value = "";
                if (file) void readPhoto(file);
              }}
            />
            <label
              htmlFor="item-photo"
              aria-busy={photoBusy}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files?.[0];
                if (file) void readPhoto(file);
              }}
              className={`flex items-center gap-3 rounded-2xl border border-dashed px-4 py-3.5 transition-colors ${
                photoBusy
                  ? "cursor-progress border-line bg-paper-deep text-ink-faint"
                  : "cursor-pointer border-line bg-paper text-ink-soft hover:border-line-strong hover:bg-paper-deep hover:text-ink"
              }`}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-paper-raised">
                <Camera aria-hidden="true" className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">
                  {photoBusy ? "Reading the garment…" : "Use a photo"}
                </span>
                <span className="block text-xs leading-5 text-ink-faint">
                  {photoBusy
                    ? "This takes a few seconds."
                    : "Drop a photo, or pick one. We fill in what we can see — check it before saving."}
                </span>
              </span>
            </label>
            {photoError && (
              <p
                role="alert"
                className="mt-2 flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-sm text-danger"
              >
                <AlertTriangle
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0"
                />
                {photoError}
              </p>
            )}
          </div>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="item-name" className="text-sm font-semibold">
              Name
            </label>
            <input
              ref={nameRef}
              id="item-name"
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={80}
              placeholder="e.g. Olive rain shell"
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? "item-name-error" : undefined}
              className="mt-2 h-11 w-full rounded-xl border border-line bg-paper px-3.5 text-sm text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
            />
            {nameError && (
              <p id="item-name-error" className="mt-1.5 text-xs text-danger">
                {nameError}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="item-type" className="text-sm font-semibold">
              Type
            </label>
            <select
              id="item-type"
              name="type"
              value={type}
              onChange={(event) => changeType(event.target.value as ClothingType)}
              aria-invalid={Boolean(typeError)}
              aria-describedby={typeError ? "item-type-error" : undefined}
              className="mt-2 h-11 w-full rounded-xl border border-line bg-paper px-3.5 text-sm text-ink focus:border-line-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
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
              <option value="other">Other</option>
            </select>
            {typeError && (
              <p id="item-type-error" className="mt-1.5 text-xs text-danger">
                {typeError}
              </p>
            )}
          </div>

          {type === "other" ? (
            <div>
              <label htmlFor="item-category" className="text-sm font-semibold">
                Category
              </label>
              <select
                id="item-category"
                name="category"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as ClothingCategory)
                }
                required
                aria-invalid={Boolean(categoryError)}
                aria-describedby={
                  categoryError ? "item-category-error" : undefined
                }
                className="mt-2 h-11 w-full rounded-xl border border-line bg-paper px-3.5 text-sm text-ink focus:border-line-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {CLOTHING_CATEGORIES.map((option) => (
                  <option key={option} value={option}>
                    {CATEGORY_LABELS[option]}
                  </option>
                ))}
              </select>
              {categoryError && (
                <p id="item-category-error" className="mt-1.5 text-xs text-danger">
                  {categoryError}
                </p>
              )}
            </div>
          ) : (
            <div className="flex items-end">
              <p className="w-full rounded-xl border border-dashed border-line px-3.5 py-2.5 text-xs leading-5 text-ink-faint">
                This type is filed under{" "}
                <span className="font-semibold text-ink-soft">
                  {CATEGORY_LABELS[category]}
                </span>
                .
              </p>
            </div>
          )}
        </div>

        <fieldset className="mt-6">
          <legend className="text-sm font-semibold">Style</legend>
          <StyleFields
            idPrefix="item-style"
            color={color}
            formality={formality}
            errors={{
              color: colorError ? "Choose a colour from the list." : undefined,
              formality: formalityError
                ? "Choose a formality from the list."
                : undefined,
            }}
            onChange={(facts) => {
              setColor(facts.color);
              setFormality(facts.formality);
            }}
          />
        </fieldset>

        <fieldset className="mt-6">
          <legend className="text-sm font-semibold">Descriptors</legend>
          <p className="mt-1 text-xs leading-5 text-ink-faint">
            Pick the words that sound like this piece. They help with warmth,
            rain, wind, and breathability.
          </p>
          {descriptorNotice && (
            <p
              role="status"
              className="mt-3 flex items-start gap-2 rounded-xl border border-line-strong bg-paper-deep px-3 py-2.5 text-xs leading-5 text-ink-soft"
            >
              <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              {descriptorNotice}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {DESCRIPTOR_PRESETS.map((descriptor) => {
              const selected = descriptors.includes(descriptor);

              return (
                <button
                  key={descriptor}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleDescriptor(descriptor)}
                  className={`pressable inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-medium ${
                    selected
                      ? "border-ink bg-ink text-paper"
                      : "border-line bg-paper text-ink-soft hover:border-line-strong hover:text-ink"
                  }`}
                >
                  {selected && <Check aria-hidden="true" className="size-3" />}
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
                  onClick={() => toggleDescriptor(descriptor)}
                  className="inline-flex items-center gap-1 rounded-full border border-sky/40 bg-sky/10 px-2.5 py-1.5 text-xs font-medium text-sky-deep"
                >
                  {descriptor}
                  <X aria-hidden="true" className="size-3" />
                </button>
              ))}
            </div>
          )}

          <div className="mt-3 flex gap-2">
            <label htmlFor="custom-descriptor" className="sr-only">
              Custom descriptor
            </label>
            <input
              id="custom-descriptor"
              value={customTag}
              onChange={(event) => setCustomTag(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addCustomTag();
                }
              }}
              maxLength={24}
              placeholder="Add your own tag"
              className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-paper px-3.5 text-sm text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
            />
            <button
              type="button"
              onClick={addCustomTag}
              className="pressable inline-flex h-10 items-center gap-1 rounded-xl border border-line px-3.5 text-xs font-semibold text-ink-soft hover:border-line-strong hover:bg-paper-deep hover:text-ink"
            >
              <Plus aria-hidden="true" className="size-3.5" />
              Add
            </button>
          </div>

          {descriptors.map((descriptor) => (
            <input
              key={descriptor}
              type="hidden"
              name="descriptors"
              value={descriptor}
            />
          ))}

          {tagError && (
            <p role="alert" className="mt-2 text-xs text-danger">
              {tagError}
            </p>
          )}
          {descriptorError && (
            <p role="alert" className="mt-2 text-xs text-danger">
              {descriptorError}
            </p>
          )}
        </fieldset>

        <div className="mt-6">
          <label htmlFor="item-description" className="text-sm font-semibold">
            Description <span className="font-normal text-ink-faint">optional</span>
          </label>
          <textarea
            id="item-description"
            name="description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Fabric, fit, and anything that matters in weather — e.g. lightweight cotton, loose fit, dries quickly."
            aria-invalid={Boolean(descriptionError)}
            aria-describedby={
              descriptionError ? "item-description-error" : undefined
            }
            className="mt-2 w-full resize-y rounded-xl border border-line bg-paper px-3.5 py-3 text-sm leading-6 text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
          />
          <div className="mt-1.5 flex items-start justify-between gap-3">
            {descriptionError ? (
              <p id="item-description-error" className="text-xs text-danger">
                {descriptionError}
              </p>
            ) : (
              <span />
            )}
            <span className="text-[0.7rem] text-ink-faint">
              {description.length}/500
            </span>
          </div>
        </div>

        <div className="mt-7 flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="pressable rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink-soft hover:border-line-strong hover:bg-paper-deep hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={pending}
            className="pressable inline-flex items-center justify-center rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper hover:bg-sky-deep disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? "Saving…" : item ? "Save changes" : "Add to wardrobe"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
