// Which card to use for a purchase: points with bonus caps, the best redemption for a goal, promotions, merchant
// discounts, and finishing a fee waiver. Brought over from the credit-card-manager app; amounts are in baht.
import type { CardProduct, Currency, MerchantGroup, Promotion, PurchaseCategory } from "./card-catalog/schema.ts";
import type { WaiverProgress } from "./card-waiver.ts";

export type Purchase = {
  amount: number;
  where: MerchantGroup[]; // e.g. ["onesiam"], ["the_mall_group"], ["online"], []
  category: PurchaseCategory;
  installment: boolean; // paying with a 0% installment plan
  date: string; // YYYY-MM-DD
  /** Set when `amount` is the total of several months of spend (market comparison): caps scale to match. */
  months?: number;
};

export type Goal = "best" | "rop" | "cash";

/** Baht value of one unit of each currency. User-adjustable later; these are the research defaults. */
export const DEFAULT_VALUATIONS: Record<Currency, number> = {
  rop_mile: 0.4,
  airasia_point: 0.075,
  flyerbonus_point: 0.3,
  thb: 1,
  uob_rewards: 0, // reward currencies are valued through their redemptions, never directly
  k_point: 0,
  m_point: 0,
  ktc_rop_point: 0,
  thai_amex_point: 0,
};

export type CardInput = {
  id: string;
  label: string;
  product: CardProduct;
  feeAmount: number;
  waiver: WaiverProgress | null;
  waiverDeadline: string | null;
};

export type Line = { label: string; value: number; detail?: string };

export type Recommendation = {
  cardId: string;
  label: string;
  total: number; // baht value of everything scored
  points: number;
  pointsCurrency: Currency;
  redemption: { label: string; units: number; unitCurrency: Currency } | null;
  lines: Line[];
  conditions: string[]; // what the user must do or check (registration, shops, caps)
  info: string[]; // matched promotions that are not scored
  waiverNote: string | null;
};

const intersects = (a: readonly string[] | undefined, b: readonly string[]) => !!a?.some((x) => b.includes(x));
const inRange = (date: string, from?: string, to?: string) => (!from || date >= from) && (!to || date <= to);
const UNIT_NAMES: Partial<Record<Currency, string>> = {
  rop_mile: "ROP miles",
  airasia_point: "AirAsia points",
  flyerbonus_point: "FlyerBonus points",
};
const fmt = (n: number) => `฿${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

/** Points earned on `spend`, with the best matching bonus and its cap. */
export function earnPoints(product: CardProduct, spend: number, purchase: Purchase) {
  const { spendPer, points } = product.earn.base;
  const notes: string[] = [];
  const basePoints = Math.floor(spend / spendPer) * points;

  const bonus = product.earn.bonuses
    .filter((b) => intersects(b.merchantGroups, purchase.where) && inRange(purchase.date, b.validFrom, b.validTo))
    // Per-slip minimums: a total over several months says nothing about slip size, so those bonuses are left out.
    .filter((b) => !(b.minSpend?.per === "slip" && (purchase.months || spend < b.minSpend.amount)))
    .sort((a, b) => b.multiplier - a.multiplier)[0];
  if (!bonus) return { points: basePoints, bonusLabel: null as string | null, notes };

  if (bonus.minSpend && bonus.minSpend.per !== "slip") {
    notes.push(`${bonus.label}: needs ≥ ${fmt(bonus.minSpend.amount)} per ${bonus.minSpend.per}.`);
  }
  // A cap applies once per period; spread over `months`, it applies that many times.
  const scale = !bonus.cap || !purchase.months ? 1 : bonus.cap.period === "year" ? Math.max(1, purchase.months / 12) : purchase.months;
  const eligibleSpend = bonus.cap?.spend ? Math.min(spend, bonus.cap.spend * scale) : spend;
  let extra = Math.floor(eligibleSpend / spendPer) * points * (bonus.multiplier - 1);
  if (bonus.cap?.points) extra = Math.min(extra, bonus.cap.points * scale);
  if (bonus.cap && !purchase.months) notes.push(`Bonus cap per ${bonus.cap.period} assumed unused so far.`);
  return { points: basePoints + extra, bonusLabel: bonus.label, notes };
}

/** Best way to turn this card's points into value for the chosen goal. */
export function bestRedemption(product: CardProduct, date: string, goal: Goal, valuations = DEFAULT_VALUATIONS) {
  const options = product.redemptions
    .filter((r) => inRange(date, r.validFrom, r.validTo))
    .filter((r) => (goal === "rop" ? r.to === "rop_mile" : goal === "cash" ? r.to === "thb" : true))
    .map((r) => ({ r, perPoint: (r.get / r.points) * valuations[r.to] }))
    .sort((a, b) => b.perPoint - a.perPoint);
  return options[0] ?? null;
}

export function recommend(
  purchase: Purchase,
  cards: CardInput[],
  promotions: readonly Promotion[],
  goal: Goal,
  valuations = DEFAULT_VALUATIONS,
): Recommendation[] {
  const results = cards.map((card): Recommendation => {
    const { product } = card;
    const lines: Line[] = [];
    const conditions: string[] = [];
    const info: string[] = [];

    // Promotions for this card.
    const matching = promotions.filter(
      (p) =>
        (p.eligibleProducts ? p.eligibleProducts.includes(product.id) : p.issuer === product.issuer) &&
        inRange(purchase.date, p.validFrom, p.validTo) &&
        (!p.categories || p.categories.includes(purchase.category)) &&
        (!p.merchantGroups || intersects(p.merchantGroups, purchase.where)) &&
        (!p.requiresInstallment || purchase.installment) &&
        purchase.amount >= p.minSpend,
    );
    const cashbackPromo = matching
      .filter((p) => p.kind === "cashback")
      .map((p) => ({ p, value: Math.min((purchase.amount * p.cashbackPercent) / 100, p.cashbackCap ?? Infinity) }))
      .sort((a, b) => b.value - a.value)[0];
    for (const p of matching.filter((m) => m.kind === "info")) info.push(`${p.title} (until ${p.validTo})`);

    // Instant merchant discount (e.g. M LIVE 5% at The Mall Group).
    const discount = product.merchantDiscounts.find((d) => intersects(d.merchantGroups, purchase.where));
    let discountValue = discount ? (purchase.amount * discount.percent) / 100 : 0;
    let promoValue = cashbackPromo?.value ?? 0;
    if (discount && cashbackPromo && !discount.combinableWithPromos) {
      // Can't stack: keep whichever is worth more.
      if (discountValue >= promoValue) promoValue = 0;
      else discountValue = 0;
    }
    if (discountValue > 0 && discount) {
      lines.push({ label: discount.label, value: discountValue });
      conditions.push(`Discount excludes: ${discount.exclusions.join("; ")}.`);
    }
    if (promoValue > 0 && cashbackPromo) {
      const p = cashbackPromo.p;
      lines.push({ label: `${p.cashbackPercent}% promo cash back`, value: promoValue, detail: p.title });
      if (p.registration) conditions.push(`Register first: ${p.registration}.`);
      if (p.shops.length) conditions.push(`Participating shops: ${p.shops.join(", ")}.`);
      conditions.push(`Promo ends ${p.validTo}.`);
      conditions.push(...p.notes);
    }

    // Points on what is actually paid.
    const paid = purchase.amount - discountValue;
    const earned = earnPoints(product, paid, purchase);
    conditions.push(...earned.notes);
    const red = bestRedemption(product, purchase.date, goal, valuations);
    const pointsValue = red ? earned.points * red.perPoint : 0;
    const redemption = red ? { label: red.r.label ?? "", units: (earned.points * red.r.get) / red.r.points, unitCurrency: red.r.to } : null;
    if (pointsValue > 0 && red) {
      const units = Math.floor(redemption!.units).toLocaleString("en-US");
      lines.push({
        label: `${product.rewardCurrency === "thb" ? "Cash back" : `${earned.points.toLocaleString("en-US")} points`}${earned.bonusLabel ? ` (${earned.bonusLabel})` : ""}`,
        value: pointsValue,
        detail: red.r.to === "thb" ? `${red.r.label ?? "cash value"}` : `≈ ${units} ${UNIT_NAMES[red.r.to] ?? red.r.to}`,
      });
      if (red.r.minPoints && earned.points < red.r.minPoints) {
        conditions.push(`Redemption needs at least ${red.r.minPoints.toLocaleString("en-US")} points in total.`);
      }
    } else if (goal === "rop" && !red) {
      conditions.push("This card's points can't become ROP miles.");
    }

    // Fee waiver: scored only when this purchase completes the condition.
    let waiverNote: string | null = null;
    const w = card.waiver;
    if (w && !w.met && card.feeAmount > 0) {
      const rule = product.waiver;
      const counts =
        rule.type === "spend" ? purchase.amount :
        rule.type === "spend_at" ? (intersects(rule.merchantGroups, purchase.where) ? purchase.amount : 0) :
        rule.type === "transactions" ? 1 : 0;
      if (counts > 0 && counts >= w.remaining) {
        lines.push({ label: "Completes the annual-fee waiver", value: card.feeAmount, detail: w.description });
      } else if (counts > 0) {
        const left = w.remaining - counts;
        waiverNote = `Counts toward the fee waiver: ${w.unit === "THB" ? fmt(left) : `${left} transactions`} still needed${card.waiverDeadline ? ` by ${card.waiverDeadline}` : ""}.`;
      }
    }

    return {
      cardId: card.id,
      label: card.label,
      total: lines.reduce((s, l) => s + l.value, 0),
      points: earned.points,
      pointsCurrency: product.rewardCurrency,
      redemption,
      lines,
      conditions: [...new Set(conditions)],
      info,
      waiverNote,
    };
  });
  return results.sort((a, b) => b.total - a.total);
}
