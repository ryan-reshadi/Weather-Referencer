"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import {
  ChevronDown,
  Loader2,
  LogOut,
  MapPin,
  Settings,
  Shirt,
  UserRound,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import {
  SAVED_LOCATION_MENU_LIMIT,
  type SavedLocation,
} from "@/lib/saved-locations";
import { displayNameForUser, initialsForUser } from "@/lib/user";
import { forecastPath } from "@/lib/weather/location-label";

type MenuUser = {
  name?: string | null;
  email: string;
};

export function AccountMenu({
  user,
  savedLocations,
}: {
  user: MenuUser;
  savedLocations: SavedLocation[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const focusFirstOnOpen = useRef(false);
  const menuId = useId();
  const triggerId = useId();
  const savedEmptyId = useId();

  const name = displayNameForUser(user);
  const initials = initialsForUser(user);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (
        rootRef.current &&
        event.target instanceof Node &&
        !rootRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open || !focusFirstOnOpen.current) return;

    focusFirstOnOpen.current = false;
    menuItems()[0]?.focus();
  }, [open]);

  function menuItems() {
    return Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not([disabled])',
      ) ?? [],
    );
  }

  function focusItem(index: number) {
    const items = menuItems();

    if (!items.length) return;

    items[((index % items.length) + items.length) % items.length]?.focus();
  }

  function openWithFocus() {
    focusFirstOnOpen.current = true;
    setOpen(true);
  }

  function handleMenuKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }

    if (event.key === " ") {
      const item = document.activeElement;

      if (
        item instanceof HTMLElement &&
        item.getAttribute("role") === "menuitem"
      ) {
        event.preventDefault();
        item.click();
      }

      return;
    }

    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }

    event.preventDefault();

    const items = menuItems();

    if (!items.length) return;

    const current = items.indexOf(document.activeElement as HTMLElement);

    if (event.key === "Home") {
      focusItem(0);
      return;
    }

    if (event.key === "End") {
      focusItem(items.length - 1);
      return;
    }

    if (event.key === "ArrowDown") {
      focusItem(current < 0 ? 0 : current + 1);
      return;
    }

    focusItem(current < 0 ? items.length - 1 : current - 1);
  }

  function handleBlur(event: React.FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setOpen(false);
    }
  }

  function signOut() {
    if (pending) return;

    startTransition(async () => {
      await authClient.signOut();
      router.push("/");
      router.refresh();
    });
  }

  return (
    <div ref={rootRef} className="relative" onBlur={handleBlur}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();

            if (open) {
              setOpen(false);
            } else {
              openWithFocus();
            }

            return;
          }

          if (event.key === "ArrowDown") {
            event.preventDefault();

            if (open) {
              menuItems()[0]?.focus();
            } else {
              openWithFocus();
            }

            return;
          }

          if (event.key === "Escape" && open) {
            event.preventDefault();
            setOpen(false);
          }
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Account menu for ${name}`}
        title="Account menu"
        className="pressable flex items-center gap-2 rounded-full border border-line bg-paper-raised/60 py-1 pl-1 pr-2.5 text-ink-soft hover:border-line-strong hover:bg-paper-deep hover:text-ink"
      >
        <Avatar initials={initials} className="size-8 text-[0.65rem]" />
        <span className="hidden max-w-36 truncate text-sm font-medium md:block">
          {name}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`size-4 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="absolute right-0 top-[calc(100%+0.5rem)] z-40 w-64 overflow-hidden rounded-2xl border border-line bg-paper-raised shadow-lift">
          <div className="border-b border-line bg-paper/60 p-3.5">
            <div className="flex items-center gap-3">
              <Avatar initials={initials} className="size-10 text-xs" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{name}</p>
                <p
                  className="truncate text-xs text-ink-faint"
                  title={user.email}
                >
                  {user.email}
                </p>
              </div>
            </div>
          </div>

          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-labelledby={triggerId}
            aria-describedby={
              savedLocations.length === 0 ? savedEmptyId : undefined
            }
            onKeyDown={handleMenuKeyDown}
            className="p-1.5"
          >
            <MenuLink
              href="/profile"
              label="Profile"
              current={pathname.startsWith("/profile")}
              onSelect={() => setOpen(false)}
              icon={<UserRound aria-hidden="true" className="size-4" />}
            />
            <MenuLink
              href="/wardrobe"
              label="Wardrobe"
              current={pathname.startsWith("/wardrobe")}
              onSelect={() => setOpen(false)}
              icon={<Shirt aria-hidden="true" className="size-4" />}
            />
            <MenuLink
              href="/settings"
              label="Settings"
              current={pathname.startsWith("/settings")}
              onSelect={() => setOpen(false)}
              icon={<Settings aria-hidden="true" className="size-4" />}
            />

            <div role="separator" className="my-1 border-t border-line" />

            <div role="group" aria-label="Saved locations">
              <p
                aria-hidden="true"
                className="px-3 pb-1 pt-1.5 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-ink-faint"
              >
                Saved locations
              </p>
              {savedLocations.length === 0 ? (
                <p
                  id={savedEmptyId}
                  className="px-3 pb-2 text-xs leading-5 text-ink-faint"
                >
                  No saved places yet — open a forecast and choose Save this
                  place.
                </p>
              ) : (
                savedLocations
                  .slice(0, SAVED_LOCATION_MENU_LIMIT)
                  .map((place) => (
                    <MenuLink
                      key={place.id}
                      href={forecastPath(place)}
                      label={place.label}
                      current={false}
                      onSelect={() => setOpen(false)}
                      icon={
                        <MapPin aria-hidden="true" className="size-4" />
                      }
                    />
                  ))
              )}
              <MenuLink
                href="/settings#saved-locations"
                label="Manage saved locations"
                current={false}
                onSelect={() => setOpen(false)}
                icon={<Settings aria-hidden="true" className="size-4" />}
              />
            </div>

            <div role="separator" className="my-1 border-t border-line" />

            <button
              type="button"
              role="menuitem"
              onClick={pending ? undefined : signOut}
              aria-disabled={pending}
              aria-busy={pending}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-danger transition-colors hover:bg-danger/10 aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
            >
              {pending ? (
                <Loader2
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
              ) : (
                <LogOut aria-hidden="true" className="size-4" />
              )}
              {pending ? "Signing out…" : "Log out"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MenuLink({
  href,
  label,
  current,
  onSelect,
  icon,
}: {
  href: string;
  label: string;
  current: boolean;
  onSelect: () => void;
  icon: ReactNode;
}) {
  return (
    <Link
      href={href}
      role="menuitem"
      onClick={onSelect}
      aria-current={current ? "page" : undefined}
      className={`flex min-w-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
        current
          ? "bg-paper-deep text-ink"
          : "text-ink-soft hover:bg-paper-deep hover:text-ink"
      }`}
    >
      {icon}
      <span className="truncate">{label}</span>
    </Link>
  );
}

function Avatar({
  initials,
  className,
}: {
  initials: string;
  className: string;
}) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full border border-line bg-paper-deep font-bold tracking-wide text-ink-soft ${className}`}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
