import Link from "next/link";
import { SunMedium } from "lucide-react";

export function Logo({
  href = "/",
  compact = false,
}: {
  href?: string;
  compact?: boolean;
}) {
  return (
    <Link
      href={href}
      className="group inline-flex items-center gap-2.5 rounded-full focus-visible:outline-offset-4"
      aria-label="Weather Referencer home"
    >
      <span className="grid size-9 place-items-center rounded-full bg-ink text-paper shadow-sm transition-transform duration-200 group-hover:-rotate-12">
        <SunMedium aria-hidden="true" size={19} strokeWidth={1.8} />
      </span>
      <span
        className={`text-[0.95rem] font-semibold tracking-[-0.02em] ${
          compact ? "hidden sm:inline" : ""
        }`}
      >
        Weather <span className="font-normal text-ink-soft">Referencer</span>
      </span>
    </Link>
  );
}
