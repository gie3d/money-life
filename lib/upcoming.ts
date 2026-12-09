import { dueWithin } from "./bills.ts";
import { cardLabel, nextFee, nextPayment } from "./cards.ts";
import { payments } from "./plan.ts";
import type { Bill, CreditCard, PlanItem } from "./types.ts";

/** One payment coming up: a bill, a card's payment or yearly fee, or a cost in a spending plan. */
export type Due = {
  date: string;
  kind: "bill" | "card" | "fee" | "plan";
  name: string;
  /** What it is, under the name: the bill's group, the plan's name, "may be waived". */
  detail: string | null;
  /** Null when it isn't known: a card payment without a debt that holds its balance. */
  amount: number | null;
  href: string;
};

const plusDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * Everything due from `today` to `days` days ahead, soonest first: bills still running, unpaid card payments (with
 * what's owed on the card, from its debt) and yearly fees on cards in use, and the costs of active spending plans not
 * yet ticked off. Plan income and card expiry aren't payments, so they're left out.
 */
export function dueSoon({ today, days = 30, bills, cards, owedOn, planItems, planName }: {
  today: string;
  days?: number;
  bills: Bill[];
  cards: CreditCard[];
  /** What's owed on a debt today (a positive amount), by its asset id; undefined when nothing is recorded. */
  owedOn: (accountId: number) => number | undefined;
  /** The items of active plans. */
  planItems: PlanItem[];
  planName: (planId: number) => string;
}): Due[] {
  const until = plusDays(today, days);
  const out: Due[] = [];

  for (const { bill, date } of dueWithin(bills, today, days)) {
    out.push({ date, kind: "bill", name: bill.name, detail: bill.saveUp ? `${bill.group} · saved toward` : bill.group, amount: bill.amount, href: "/bills" });
  }

  for (const card of cards) {
    if (card.status === "closed") continue;
    const pay = nextPayment(card, today);
    if (pay && !pay.paid && pay.date <= until) {
      const owed = card.debtAccountId !== null ? owedOn(card.debtAccountId) : undefined;
      out.push({
        date: pay.date, kind: "card", name: cardLabel(card),
        detail: card.autopay === "full" ? "Auto-debit" : card.autopay === "minimum" ? "Auto-debit, minimum only" : "Card payment",
        amount: owed ?? null, href: `/spending/cards/${card.id}`,
      });
    }
    const fee = nextFee(card, today);
    if (fee && fee <= until && (card.feeAmount ?? 0) > 0) {
      out.push({
        date: fee, kind: "fee", name: cardLabel(card), detail: card.feeWaiver ? "Yearly fee · may be waived" : "Yearly fee",
        amount: card.feeAmount, href: `/spending/cards/${card.id}`,
      });
    }
  }

  // A one-off or the next of a recurring cost; an item ticked off is done with.
  const live = planItems.filter((i) => !i.done && i.kind !== "income");
  for (const p of payments(live)) {
    if (p.date < today || p.date > until) continue;
    const item = live.find((i) => i.id === p.itemId)!;
    out.push({ date: p.date, kind: "plan", name: p.name, detail: planName(item.planId), amount: p.amount, href: `/plans/${item.planId}` });
  }

  return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}
