import { savedIn } from "./savings.ts";
import { monthsBetween, shiftMonth } from "./spending.ts";
import type { Bill, Entry, MonthlyIncome, MonthlySpending, Spending } from "./types.ts";

/**
 * Where a month's money went. Two sides that should meet: what the income left after spending (from the Spending
 * pages), and what your assets actually took in (from their records). The gap between them is money that isn't
 * accounted for: spending not logged, or a balance not brought up to date (or, the other way, income not logged).
 */

/** One asset's records, and how it is tracked. */
export type FlowAsset = {
  id: number;
  categoryId: number;
  /** Investments take money in through buys and sales; a balance (cash, saving, debt) through its own change. */
  investment: boolean;
  /**
   * Whether the asset's first record is money put in (an investment whose first trade is a purchase) rather than
   * what it was already worth when tracking began (a balance's first record, or holdings entered as a total).
   */
  firstIsFlow: boolean;
  entries: Entry[];
};

export type MonthFlow = {
  month: string;
  /** Null when no income is recorded for the month. */
  income: number | null;
  everyday: number;
  hobbies: number;
  bills: number;
  spent: number;
  /** Income less spending: what should have reached your assets. Null without income. */
  left: number | null;
  /** What your assets took in, net: balances' change plus money put into investments, debts paid off included. */
  saved: number;
  /** `saved` by asset category, largest move first. */
  byCategory: { categoryId: number; amount: number }[];
  /** `left` less `saved`: positive is money that went somewhere unrecorded, negative is more than the income left. */
  unaccounted: number | null;
  /** Balances (cash, saving, debt) held during the month, and how many of them have a record in it. */
  balances: number;
  updated: number;
  /** The month isn't over yet. */
  partial: boolean;
  /**
   * Net worth at the end of the month before and at the end of this one (or today), and what the change is made of:
   * `saved` (above), `market` (investments rising or falling on their own) and `added` (what assets held when they were
   * first recorded this month: already yours, just not tracked). end = start + saved + market + added.
   */
  start: number;
  end: number;
  market: number;
  added: number;
};

const lastDay = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

/**
 * What one asset took in between the end of the day `from` and the end of `to`. A balance counts its whole change
 * (interest included: it is small, and can't be told apart from a deposit); an investment only the money that went
 * in or out, so a market move isn't counted as saving. Before its first record an asset holds nothing, and that first
 * record is what it was already worth, unless `firstIsFlow`.
 */
export function assetFlow(a: FlowAsset, from: string, to: string): number {
  return assetMonth(a, from, to).flow;
}

/**
 * One asset between the end of `from` and the end of `to`: its value at each end, the money that went in or out
 * (`flow`, as in assetFlow), and what it held when first recorded in between (`added`). Whatever is left of the change
 * is the market: end − start − flow − added, zero for a balance.
 */
export function assetMonth(a: FlowAsset, from: string, to: string) {
  const list = [...a.entries].sort((x, y) => x.date.localeCompare(y.date));
  const at = (d: string) => list.filter((e) => e.date <= d).at(-1)?.value ?? 0;
  const start = at(from);
  const end = at(to);
  const first = list[0];
  if (!first || first.date > to) return { start, end, flow: 0, added: 0, market: 0 };
  const opening = first.date > from && !a.firstIsFlow ? first : null;
  const added = opening ? opening.value : 0;
  const flow = a.investment
    ? list.filter((e) => e.date > from && e.date <= to && e !== opening).reduce((s, e) => s + e.contribution, 0)
    : end - start - added;
  return { start, end, flow, added, market: end - start - flow - added };
}

/** The flow of every month from `fromMonth` to the month of `today`, oldest first. */
export function monthFlows(
  fromMonth: string, today: string, assets: FlowAsset[],
  income: MonthlyIncome[], everyday: MonthlySpending[], hobbies: Pick<Spending, "date" | "amount">[], bills: Bill[],
): MonthFlow[] {
  return monthsBetween(fromMonth, today.slice(0, 7)).map((month) => {
    const from = lastDay(shiftMonth(month, -1));
    const end = lastDay(month);
    const to = end < today ? end : today;
    const parts = assets.map((a) => ({ a, ...assetMonth(a, from, to) }));
    const flows = parts.map((p) => ({ a: p.a, amount: p.flow }));
    const total = (k: "start" | "end" | "market" | "added") => parts.reduce((s, p) => s + p[k], 0);
    const saved = flows.reduce((s, f) => s + f.amount, 0);
    const cats = new Map<number, number>();
    for (const f of flows) if (Math.abs(f.amount) > 0.005) cats.set(f.a.categoryId, (cats.get(f.a.categoryId) ?? 0) + f.amount);
    const byCategory = [...cats].map(([categoryId, amount]) => ({ categoryId, amount })).sort((x, y) => Math.abs(y.amount) - Math.abs(x.amount));

    // The spending side, as the savings rate counts it; without income only the spending is known.
    const withIncome = savedIn(month, income, everyday, hobbies, bills);
    const spending = withIncome ?? savedIn(month, [{ month, amount: 0 }], everyday, hobbies, bills)!;
    const left = withIncome ? withIncome.saved : null;

    const held = assets.filter((a) => !a.investment && a.entries.some((e) => e.date <= to));
    return {
      month,
      income: withIncome ? withIncome.income : null,
      everyday: spending.everyday, hobbies: spending.hobbies, bills: spending.bills, spent: spending.spent,
      left, saved, byCategory,
      unaccounted: left === null ? null : left - saved,
      balances: held.length,
      updated: held.filter((a) => a.entries.some((e) => e.date > from && e.date <= to)).length,
      partial: end >= today,
      start: total("start"), end: total("end"), market: total("market"), added: total("added"),
    };
  });
}
