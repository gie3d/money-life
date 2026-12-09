import { addMonths } from "./plan.ts";
import type { Bill } from "./types.ts";

export const EVERY = [
  { id: 1, label: "Every month", short: "Monthly" },
  { id: 3, label: "Every 3 months", short: "Quarterly" },
  { id: 6, label: "Every 6 months", short: "Half-yearly" },
  { id: 12, label: "Every year", short: "Yearly" },
] as const;

/**
 * Groups offered when adding a bill; any other name can be typed. No "Loans": a loan is a debt on Assets, since paying
 * it down isn't spending (see lib/guidance.ts).
 */
export const BILL_GROUPS = ["Home", "Utilities", "Phone & internet", "Subscriptions", "Insurance", "Transport", "Other"];

/** A bill's cost spread evenly over the months, so a yearly 1,200 counts as 100 a month. */
export const perMonth = (amount: number, everyMonths: number) => amount / everyMonths;

/** True if the bill has ended before `today` (its last payment is behind it). */
export const ended = (b: Pick<Bill, "endDate">, today: string) => b.endDate !== null && b.endDate < today;

/** The next payment on or after `today`, or null once the bill has ended. Each date counts from the first, so a day clamped to the 28th comes back to the 31st. */
export function nextDue(b: Pick<Bill, "firstDue" | "everyMonths" | "endDate">, today: string): string | null {
  let k = 0;
  let date = b.firstDue;
  while (date < today) date = addMonths(b.firstDue, ++k * b.everyMonths);
  return b.endDate !== null && date > b.endDate ? null : date;
}

/** What a bill costs a month now, and with the plan applied (dropped, or at the planned amount). */
export function monthly(b: Pick<Bill, "amount" | "everyMonths" | "planAmount" | "planDrop">) {
  const now = perMonth(b.amount, b.everyMonths);
  const planned = b.planDrop ? 0 : perMonth(b.planAmount ?? b.amount, b.everyMonths);
  return { now, planned };
}

/** Totals of the bills still running: per month and per year, now and with the plan. */
export function totals(bills: Bill[], today: string) {
  const live = bills.filter((b) => !ended(b, today));
  const now = live.reduce((s, b) => s + monthly(b).now, 0);
  const planned = live.reduce((s, b) => s + monthly(b).planned, 0);
  return { now, planned, saving: now - planned, count: live.length };
}

/** Payments due from `today` to `days` days ahead, soonest first. */
export function dueWithin(bills: Bill[], today: string, days: number): { bill: Bill; date: string }[] {
  const until = new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  return bills
    .map((bill) => ({ bill, date: nextDue(bill, today) }))
    .filter((x): x is { bill: Bill; date: string } => x.date !== null && x.date <= until)
    .sort((a, b) => a.date.localeCompare(b.date));
}

const monthIndex = (date: string) => +date.slice(0, 4) * 12 + +date.slice(5, 7) - 1;

/** The dates the bill falls due in `month` (yyyy-mm): none, or one for a bill paid every month or less often. */
export function dueIn(b: Pick<Bill, "firstDue" | "everyMonths" | "endDate">, month: string): string[] {
  const out: string[] = [];
  for (let k = 0; ; k++) {
    const date = addMonths(b.firstDue, k * b.everyMonths);
    if (date.slice(0, 7) > month || (b.endDate !== null && date > b.endDate)) break;
    if (date.slice(0, 7) === month) out.push(date);
  }
  return out;
}

/** A bill saved toward, and how its pot stands today. */
export type Pot = {
  bill: Bill;
  /** The next payment. */
  due: string;
  /** Its cost spread evenly over the months between payments: what to set aside each month in the long run. */
  perMonth: number;
  /** Months left to put money in before it's due, this one included (at least 1). */
  monthsLeft: number;
  /** What the asset holds toward it: shared out among the bills saved in it, the soonest due first. */
  covered: number;
  /** What's still missing. */
  short: number;
  /** What it should hold by now, at `perMonth` since the last payment. */
  pace: number;
  /** Per month from now to be ready on the day: `short` over `monthsLeft`. */
  toBeReady: number;
  status: "ready" | "on-track" | "behind";
};

/**
 * Every bill saved toward, with what its asset already holds for it. Bills saved in the same asset share what it
 * holds, the soonest due first: what's there pays the next one before the one after. `valueOf` is the asset's value
 * today. Ended bills, and ones without an asset, are left out.
 */
export function savePots(bills: Bill[], valueOf: (accountId: number) => number, today: string): Pot[] {
  const live = bills
    .filter((b) => b.saveUp && b.accountId !== null)
    .map((bill) => ({ bill, due: nextDue(bill, today) }))
    .filter((x): x is { bill: Bill; due: string } => x.due !== null)
    .sort((a, b) => a.due.localeCompare(b.due) || a.bill.id - b.bill.id);
  const left = new Map<number, number>();
  return live.map(({ bill, due }) => {
    const id = bill.accountId!;
    const held = left.get(id) ?? Math.max(0, valueOf(id));
    const covered = Math.min(bill.amount, held);
    left.set(id, held - covered);
    const monthsLeft = Math.max(1, monthIndex(due) - monthIndex(today));
    const perMonth = bill.amount / bill.everyMonths;
    const elapsed = Math.min(bill.everyMonths, Math.max(0, bill.everyMonths - monthsLeft));
    const pace = (bill.amount * elapsed) / bill.everyMonths;
    const short = bill.amount - covered;
    const status = short < 0.005 ? "ready" : covered >= pace - 0.005 ? "on-track" : "behind";
    return { bill, due, perMonth, monthsLeft, covered, short, pace, toBeReady: short / monthsLeft, status };
  });
}
