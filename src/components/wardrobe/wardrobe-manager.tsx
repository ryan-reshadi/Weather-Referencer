"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  FolderUp,
  Pencil,
  Plus,
  Search,
  Shirt,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { ClothingFormDialog } from "@/components/wardrobe/clothing-form-dialog";
import { WardrobeImportDialog } from "@/components/wardrobe/wardrobe-import-dialog";
import {
  CATEGORY_LABELS,
  CLOTHING_CATEGORIES,
  TYPE_LABELS,
  type ClothingCategory,
  type ClothingItem,
} from "@/lib/clothing";
import { deleteClothingItem } from "@/lib/actions/clothing";
import { profileItem } from "@/lib/recommendation/attributes";
import { COLOR_LABELS, FORMALITY_LABELS } from "@/lib/style";

type Filter = "all" | ClothingCategory;

const FILTERS: Filter[] = ["all", ...CLOTHING_CATEGORIES];

const CATEGORY_DOT: Record<ClothingCategory, string> = {
  top: "bg-sky",
  bottom: "bg-rain",
  outerwear: "bg-sun",
  footwear: "bg-ink-faint",
  accessory: "bg-sky-deep",
  full_body: "bg-rain",
};

export function WardrobeManager({ items }: { items: ClothingItem[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [dialog, setDialog] = useState<{ item: ClothingItem | null } | null>(
    null,
  );
  const [importing, setImporting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, startDelete] = useTransition();

  const closeDialog = useCallback(() => setDialog(null), []);

  const counts = useMemo(() => {
    const next: Record<Filter, number> = {
      all: items.length,
      top: 0,
      bottom: 0,
      outerwear: 0,
      footwear: 0,
      accessory: 0,
      full_body: 0,
    };

    for (const item of items) next[item.category] += 1;
    return next;
  }, [items]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return items.filter((item) => {
      if (filter !== "all" && item.category !== filter) return false;
      if (!needle) return true;

      return [
        item.name,
        TYPE_LABELS[item.type],
        CATEGORY_LABELS[item.category],
        item.color ? COLOR_LABELS[item.color] : "",
        item.formality ? FORMALITY_LABELS[item.formality] : "",
        ...item.descriptors,
        item.description,
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [filter, items, query]);

  function remove(id: string) {
    setDeleteError("");
    startDelete(async () => {
      try {
        const result = await deleteClothingItem(id);
        if (!result.ok) {
          setDeleteError(result.message ?? "That item could not be removed.");
          return;
        }
        setDeleteTarget(null);
      } catch {
        setDeleteError("That item could not be removed. Try again.");
      }
    });
  }

  return (
    <div className="fade-up">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="eyebrow text-ink-faint">Your closet, indexed</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-0.05em] sm:text-5xl">
            Wardrobe
          </h1>
          <p className="mt-3 max-w-xl text-pretty text-sm leading-6 text-ink-soft">
            Add the pieces you actually wear. The more honest the description,
            the better the outfit match.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImporting(true)}
            className="pressable inline-flex items-center justify-center gap-2 rounded-full border border-line bg-paper-raised px-5 py-3 text-sm font-semibold text-ink-soft hover:border-line-strong hover:bg-paper-deep hover:text-ink"
          >
            <FolderUp aria-hidden="true" className="size-4" />
            Import a folder
          </button>
          <button
            type="button"
            onClick={() => setDialog({ item: null })}
            className="pressable inline-flex items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-paper shadow-lift hover:bg-sky-deep"
          >
            <Plus aria-hidden="true" className="size-4" />
            Add a piece
          </button>
        </div>
      </div>

      {items.length > 0 && (
        <div className="mt-8 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full max-w-md">
            <label htmlFor="wardrobe-search" className="sr-only">
              Search wardrobe
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
            />
            <input
              id="wardrobe-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search names, tags, descriptions"
              className="h-11 w-full rounded-full border border-line bg-paper-raised pl-10 pr-12 text-sm text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-ink-faint hover:bg-paper-deep hover:text-ink"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter wardrobe by category"
            className="flex flex-wrap gap-1.5"
          >
            {FILTERS.map((option) => {
              const active = filter === option;
              const label = option === "all" ? "All" : CATEGORY_LABELS[option];

              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setFilter(option)}
                  aria-pressed={active}
                  className={`pressable inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                    active
                      ? "border-ink bg-ink text-paper"
                      : "border-line bg-paper-raised text-ink-soft hover:border-line-strong hover:text-ink"
                  }`}
                >
                  {label}
                  <span
                    className={`numeric text-[0.65rem] ${
                      active ? "text-paper/60" : "text-ink-faint"
                    }`}
                  >
                    {counts[option]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {items.length > 0 && (
        <p className="mt-4 text-xs text-ink-faint" aria-live="polite">
          Showing {filtered.length} of {items.length}{" "}
          {items.length === 1 ? "piece" : "pieces"}.
        </p>
      )}

      {items.length === 0 ? (
        <EmptyWardrobe
          onAdd={() => setDialog({ item: null })}
          onImport={() => setImporting(true)}
        />
      ) : filtered.length === 0 ? (
        <div className="surface-flat mt-4 p-8 text-center">
          <p className="text-lg font-semibold tracking-[-0.02em]">
            No pieces match that view.
          </p>
          <p className="mt-2 text-sm text-ink-soft">
            Try a different search or category.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setFilter("all");
            }}
            className="pressable mt-4 rounded-full border border-line px-4 py-2 text-xs font-semibold text-ink-soft hover:border-line-strong hover:bg-paper-deep hover:text-ink"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => (
            <WardrobeCard
              key={item.id}
              item={item}
              confirming={deleteTarget === item.id}
              deleting={deleting && deleteTarget === item.id}
              error={deleteTarget === item.id ? deleteError : ""}
              onEdit={() => {
                setDeleteTarget(null);
                setDeleteError("");
                setDialog({ item });
              }}
              onAskDelete={() => {
                setDeleteTarget(item.id);
                setDeleteError("");
              }}
              onCancelDelete={() => {
                setDeleteTarget(null);
                setDeleteError("");
              }}
              onDelete={() => remove(item.id)}
            />
          ))}
        </div>
      )}

      {dialog && (
        <ClothingFormDialog item={dialog.item} onClose={closeDialog} />
      )}

      {importing && (
        <WardrobeImportDialog onClose={() => setImporting(false)} />
      )}
    </div>
  );
}

function WardrobeCard({
  item,
  confirming,
  deleting,
  error,
  onEdit,
  onAskDelete,
  onCancelDelete,
  onDelete,
}: {
  item: ClothingItem;
  confirming: boolean;
  deleting: boolean;
  error: string;
  onEdit: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
}) {
  // Profiling runs keyword regexes; keep it off the path of every keystroke.
  const profile = useMemo(() => profileItem(item), [item]);
  const styleLine = [
    item.color ? COLOR_LABELS[item.color] : "",
    item.formality ? FORMALITY_LABELS[item.formality] : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="surface-flat flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`size-1.5 rounded-full ${CATEGORY_DOT[item.category]}`}
            />
            <p className="eyebrow text-ink-faint">
              {CATEGORY_LABELS[item.category]}
            </p>
          </div>
          <h2 className="mt-2 text-lg font-semibold leading-6 tracking-[-0.025em]">
            {item.name}
          </h2>
          <p className="mt-1 text-xs text-ink-faint">{TYPE_LABELS[item.type]}</p>
          {styleLine && (
            <p className="mt-1 text-xs font-medium text-ink-soft">{styleLine}</p>
          )}
        </div>

        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${item.name}`}
            title="Edit"
            className="grid size-10 place-items-center rounded-full text-ink-faint hover:bg-paper-deep hover:text-ink"
          >
            <Pencil aria-hidden="true" className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={onAskDelete}
            aria-label={`Delete ${item.name}`}
            title="Delete"
            className="grid size-10 place-items-center rounded-full text-ink-faint hover:bg-danger/10 hover:text-danger"
          >
            <Trash2 aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      </div>

      {item.descriptors.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          {item.descriptors.map((descriptor) => (
            <span
              key={descriptor}
              className="rounded-full border border-line bg-paper px-2 py-0.5 text-[0.65rem] font-medium text-ink-soft"
            >
              {descriptor}
            </span>
          ))}
        </div>
      )}

      {item.description && (
        <p className="mt-3 line-clamp-3 text-xs leading-5 text-ink-soft">
          {item.description}
        </p>
      )}

      <div className="mt-auto border-t border-line pt-4">
        <div className="flex items-center gap-1.5 text-ink-faint">
          <Sparkles aria-hidden="true" className="size-3.5" />
          <p className="eyebrow">Reads as</p>
        </div>
        {profile.cues.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1">
            {profile.cues.slice(0, 4).map((cue) => (
              <span
                key={cue}
                className="rounded-full bg-paper-deep px-2 py-0.5 text-[0.65rem] font-medium text-ink-soft"
              >
                {cue}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-1.5 text-[0.7rem] leading-5 text-ink-faint">
            No specific fabric cues yet. Add a descriptor or a sentence about
            the material.
          </p>
        )}
      </div>

      {confirming && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-danger/30 bg-danger/5 p-3"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-danger"
            />
            <p className="text-xs leading-5 text-ink-soft">
              Remove <span className="font-semibold text-ink">{item.name}</span>{" "}
              from your wardrobe?
            </p>
          </div>
          {error && <p className="mt-2 text-xs text-danger">{error}</p>}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={onDelete}
              disabled={deleting}
              className="pressable rounded-full bg-danger px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {deleting ? "Removing…" : "Remove"}
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              disabled={deleting}
              className="pressable rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ink-soft hover:bg-paper-deep hover:text-ink disabled:opacity-60"
            >
              Keep it
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

function EmptyWardrobe({
  onAdd,
  onImport,
}: {
  onAdd: () => void;
  onImport: () => void;
}) {
  return (
    <div className="surface mt-8 overflow-hidden">
      <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
        <div>
          <span className="grid size-12 place-items-center rounded-full border border-line bg-paper text-ink-soft">
            <Shirt aria-hidden="true" className="size-5" />
          </span>
          <h2 className="mt-5 text-balance text-3xl font-semibold tracking-[-0.045em]">
            Your wardrobe is waiting.
          </h2>
          <p className="mt-3 max-w-lg text-sm leading-6 text-ink-soft">
            Start with the pieces you reach for most — a top, a bottom, shoes,
            and a layer for the weather. You can add the rest later.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onAdd}
              className="pressable inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-paper hover:bg-sky-deep"
            >
              <Plus aria-hidden="true" className="size-4" />
              Add your first piece
            </button>
            <button
              type="button"
              onClick={onImport}
              className="pressable inline-flex items-center gap-2 rounded-full border border-line px-5 py-3 text-sm font-semibold text-ink-soft hover:border-line-strong hover:bg-paper-deep hover:text-ink"
            >
              <FolderUp aria-hidden="true" className="size-4" />
              Import a folder of photos
            </button>
          </div>
          <Link
            href="/forecast"
            className="mt-4 inline-flex items-center text-sm font-semibold text-sky-deep hover:underline"
          >
            See a forecast first
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-2.5" aria-hidden="true">
          {["Top", "Bottom", "Layer", "Shoes"].map((label, index) => (
            <div
              key={label}
              className="rounded-2xl border border-dashed border-line bg-paper px-4 py-6 text-center"
            >
              <span className="numeric text-[0.65rem] font-bold tracking-[0.15em] text-ink-faint">
                0{index + 1}
              </span>
              <p className="mt-2 text-sm font-semibold text-ink-soft">{label}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
