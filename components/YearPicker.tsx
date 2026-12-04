"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/**
 * Picks one calendar year for the page, as a pill-shaped dropdown beside the range pills. It reads "Year" until a
 * year is picked, then shows that year filled in like a selected pill. `query` is the rest of the address to keep.
 */
export default function YearPicker({ years, year, path, query }: { years: number[]; year?: number; path: string; query: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const on = year !== undefined;

  return (
    <label className="relative shrink-0">
      <span className="sr-only">Calendar year</span>
      <select
        value={on ? String(year) : ""}
        disabled={pending}
        onChange={(e) => e.target.value && start(() => router.push(`${path}?year=${e.target.value}${query}`, { scroll: false }))}
        className={`num cursor-pointer appearance-none rounded-full py-1.5 pl-4 pr-8 text-sm font-semibold ${on ? "bg-ink text-surface" : "bg-surface text-ink-3"}`}
      >
        {!on && <option value="">Year</option>}
        {years.map((y) => (
          <option key={y} value={y}>{y}</option>
        ))}
      </select>
      <svg aria-hidden viewBox="0 0 12 12" className={`pointer-events-none absolute right-3 top-1/2 size-3 -translate-y-1/2 ${on ? "text-surface" : "text-ink-3"}`}>
        <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </label>
  );
}
