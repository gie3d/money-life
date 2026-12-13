import type { Entry } from "./types.ts";

const YEAR = 365 * 86_400_000;
const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

export type YearlyReturn = {
  /** Average return a year, compounded: the rate that makes what went in grow into what came out plus what is held. */
  rate: number;
  /** Years from the first money in to the last record. */
  years: number;
};

/**
 * Money-weighted average return a year (XIRR) over one or more assets' whole history. Every buy or transfer in counts
 * as money paid in on its day, every sale or transfer out as money taken out, and what each asset is worth at its last
 * record as taken out on that day. Null when there is nothing to work it out from, or when it covers under a year:
 * a few weeks' move turned into a yearly rate would mostly be noise.
 */
export function yearlyReturn(lists: Entry[][], minYears = 1): YearlyReturn | null {
  const flows: { t: number; amount: number }[] = [];
  for (const list of lists) {
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const last = sorted[sorted.length - 1];
    if (!last) continue;
    for (const e of sorted) if (e.contribution !== 0) flows.push({ t: ms(e.date), amount: -e.contribution });
    if (last.value !== 0) flows.push({ t: ms(last.date), amount: last.value });
  }
  if (!flows.some((f) => f.amount < 0) || !flows.some((f) => f.amount > 0)) return null;
  const t0 = Math.min(...flows.filter((f) => f.amount < 0).map((f) => f.t));
  const years = (Math.max(...flows.map((f) => f.t)) - t0) / YEAR;
  if (years < minYears) return null;

  const npv = (r: number) => flows.reduce((s, f) => s + f.amount / (1 + r) ** ((f.t - t0) / YEAR), 0);
  // Bisection between a total loss and a hundredfold a year: slower than Newton's method but it can't wander off.
  let lo = -0.9999;
  let hi = 100;
  let fLo = npv(lo);
  if (fLo * npv(hi) > 0) return null;
  for (let i = 0; i < 200 && hi - lo > 1e-9; i++) {
    const mid = (lo + hi) / 2;
    const f = npv(mid);
    if (f * fLo > 0) { lo = mid; fLo = f; } else hi = mid;
  }
  return { rate: (lo + hi) / 2, years };
}
