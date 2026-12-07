// Progress toward waiving a card's yearly fee, from the spend logged on it. The rule comes from the card catalog.
import { MERCHANT_GROUPS, type MerchantGroup, type WaiverRule } from "./card-catalog/schema.ts";
import { addMonths } from "./plan.ts";

export type SpendLike = { spentOn: string; amount: number; transactions: number; merchantGroup: string | null };

/** The year of spend that counts toward the next fee: from a year before it up to (not including) the fee date. */
export type FeeWindow = { start: string; deadline: string };

/** The window ending at `nextFee`, the next day the yearly fee is charged. */
export const feeWindow = (nextFee: string): FeeWindow => ({ start: addMonths(nextFee, -12), deadline: nextFee });

export type WaiverProgress = {
  unit: "THB" | "transactions";
  current: number;
  threshold: number;
  remaining: number;
  met: boolean;
  description: string;
};

const baht = (n: number) => `฿${n.toLocaleString("en-US")}`;

/** Describes a waiver rule in a few words, or null when there's nothing to meet. */
export function describeWaiver(rule: WaiverRule): string | null {
  switch (rule.type) {
    case "none":
      return null;
    case "free_for_life":
      return "No yearly fee, for life";
    case "spend":
      return `Spend ${baht(rule.threshold)} a year`;
    case "spend_at":
      return `Spend ${baht(rule.threshold)} a year at ${rule.merchantGroups.map((g) => MERCHANT_GROUPS[g].split(" (")[0]).join(", ")}`;
    case "transactions":
      return `${rule.threshold} purchases a year`;
  }
}

/** How far the spend logged inside `window` goes toward the rule. Null when there is nothing to track. */
export function waiverProgress(rule: WaiverRule, entries: SpendLike[], window: FeeWindow): WaiverProgress | null {
  const inWindow = entries.filter((e) => e.spentOn >= window.start && e.spentOn < window.deadline);
  let current: number;
  let unit: WaiverProgress["unit"] = "THB";
  switch (rule.type) {
    case "none":
    case "free_for_life":
      return null;
    case "spend":
      current = inWindow.reduce((s, e) => s + e.amount, 0);
      break;
    case "spend_at": {
      const groups = new Set<string>(rule.merchantGroups satisfies MerchantGroup[]);
      current = inWindow.filter((e) => e.merchantGroup && groups.has(e.merchantGroup)).reduce((s, e) => s + e.amount, 0);
      break;
    }
    case "transactions":
      unit = "transactions";
      current = inWindow.reduce((s, e) => s + e.transactions, 0);
      break;
  }
  const remaining = Math.max(0, rule.threshold - current);
  return { unit, current, threshold: rule.threshold, remaining, met: remaining === 0, description: describeWaiver(rule)! };
}

/** "฿42,000" or "3 purchases": what's left of a waiver. */
export const leftText = (p: WaiverProgress) => (p.unit === "THB" ? baht(p.remaining) : `${p.remaining} purchase${p.remaining === 1 ? "" : "s"}`);
