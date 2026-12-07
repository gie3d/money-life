import { getProduct, type CardProduct } from "./card-catalog/index.ts";
import { feeWindow, waiverProgress, type FeeWindow, type WaiverProgress } from "./card-waiver.ts";
import { addMonths } from "./plan.ts";
import type { CardSpend, CreditCard } from "./types.ts";

/** Today in Bangkok, where the banks' days are: UTC would still be yesterday until 7 in the morning. */
export const bangkokToday = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(now);

export const AUTOPAY = [
  { id: "manual", label: "I pay it myself" },
  { id: "full", label: "Auto-debit, full amount" },
  { id: "minimum", label: "Auto-debit, minimum only" },
] as const;

export const STATUS = [
  { id: "active", label: "In use" },
  { id: "cancel", label: "Thinking of cancelling" },
  { id: "closed", label: "Closed" },
] as const;

const pad = (n: number) => String(n).padStart(2, "0");

/** The date in the month of `date` on day `d`, or the month's last day if it is shorter. */
function onDay(date: string, d: number): string {
  const y = +date.slice(0, 4);
  const m = +date.slice(5, 7);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${y}-${pad(m)}-${pad(Math.min(d, last))}`;
}

/** The first date on or after `from` that falls on day `d` of its month. */
export function nextOnDay(d: number, from: string): string {
  const here = onDay(from, d);
  return here >= from ? here : onDay(addMonths(`${from.slice(0, 8)}01`, 1), d);
}

/** The last date strictly before `before` that falls on day `d` of its month. */
export function prevOnDay(d: number, before: string): string {
  const here = onDay(before, d);
  return here < before ? here : onDay(addMonths(`${before.slice(0, 8)}01`, -1), d);
}

/** Whole days from `a` to `b` (negative when `b` is earlier). */
export const daysUntil = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/**
 * The next payment date on or after `today`, and whether it has been paid already: paid when the last payment came
 * after the statement that payment settles (or, without a statement day, after the payment before it).
 */
export function nextPayment(c: Pick<CreditCard, "dueDay" | "statementDay" | "lastPaid">, today: string): { date: string; paid: boolean } | null {
  if (c.dueDay === null) return null;
  const date = nextOnDay(c.dueDay, today);
  const opens = c.statementDay !== null ? prevOnDay(c.statementDay, date) : prevOnDay(c.dueDay, date);
  return { date, paid: c.lastPaid !== null && c.lastPaid > opens };
}

/** The next day the yearly fee is charged, on or after `today`. */
export function nextFee(c: Pick<CreditCard, "feeDate">, today: string): string | null {
  if (c.feeDate === null) return null;
  let k = 0;
  let date = c.feeDate;
  while (date < today) date = addMonths(c.feeDate, ++k * 12);
  return date;
}

/** True once the card's expiry month is over. */
export const expired = (c: Pick<CreditCard, "expires">, today: string) => c.expires !== null && c.expires < today.slice(0, 7);

export type CardEvent = { card: CreditCard; date: string; kind: "payment" | "fee" | "expiry" };

/**
 * What's coming up on the cards still in use: unpaid payments within `payDays`, yearly fees within `feeDays` (so
 * there's time to meet the waiver), and cards expiring within `feeDays`. Soonest first.
 */
export function upcoming(cards: CreditCard[], today: string, payDays = 14, feeDays = 60): CardEvent[] {
  const out: CardEvent[] = [];
  for (const card of cards) {
    if (card.status === "closed") continue;
    const pay = nextPayment(card, today);
    if (pay && !pay.paid && daysUntil(today, pay.date) <= payDays) out.push({ card, date: pay.date, kind: "payment" });
    const fee = nextFee(card, today);
    if (fee && daysUntil(today, fee) <= feeDays) out.push({ card, date: fee, kind: "fee" });
    if (card.expires) {
      const end = onDay(`${card.expires}-01`, 31);
      if (end >= today && daysUntil(today, end) <= feeDays) out.push({ card, date: end, kind: "expiry" });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** "Bank · Name ··1234". */
export const cardLabel = (c: Pick<CreditCard, "bank" | "name" | "last4">) => `${c.bank} · ${c.name}${c.last4 ? ` ··${c.last4}` : ""}`;

/** "15th" for 15. */
export const ordinal = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
};

export type CardWaiver = { product: CardProduct; window: FeeWindow | null; progress: WaiverProgress | null };

/**
 * What the catalog knows about the card's yearly fee, and how far the spend logged on it goes toward waiving the next
 * one. Null for a card not linked to the catalog. `window` and `progress` need a fee date and a fee to waive.
 */
export function cardWaiver(card: CreditCard, spends: CardSpend[], today: string): CardWaiver | null {
  const product = getProduct(card.productId);
  if (!product) return null;
  const fee = card.status === "closed" ? null : nextFee(card, today);
  const charged = (card.feeAmount ?? product.annualFee.amount) > 0;
  if (!fee || !charged) return { product, window: null, progress: null };
  const window = feeWindow(fee);
  const own = spends.filter((s) => s.cardId === card.id);
  return { product, window, progress: waiverProgress(product.waiver, own, window) };
}
