// "Is another card worth getting?": a year of your spend, valued on the cards you hold and on each card you don't.
// Brought over from the credit-card-manager app; amounts are in baht.
import { recommend, type Goal, type Purchase } from "./card-advisor.ts";
import type { CardProduct, Currency, MerchantGroup, PurchaseCategory } from "./card-catalog/schema.ts";

/** Spend buckets the user fills in once (monthly baht). Each maps to how the engine sees that spend. */
export const SPEND_BUCKETS = [
  { key: "general", label: "Everyday / other", where: [], category: "general" },
  { key: "dining", label: "Restaurants & food delivery", where: ["dining"], category: "dining" },
  { key: "online", label: "Online shopping (Thai sites)", where: ["online"], category: "general" },
  { key: "grab", label: "Grab", where: ["grab"], category: "general" },
  { key: "onesiam", label: "ONESIAM malls", where: ["onesiam"], category: "general" },
  { key: "the_mall_group", label: "The Mall Group / Emporium / EmQuartier", where: ["the_mall_group"], category: "general" },
  { key: "department_store", label: "Other department stores / fashion", where: ["department_store"], category: "general" },
  { key: "overseas_fx", label: "Overseas, in foreign currency", where: ["overseas_fx"], category: "travel" },
  { key: "thai_airways", label: "Thai Airways tickets", where: ["thai_airways"], category: "travel" },
  { key: "airasia", label: "AirAsia", where: ["airasia"], category: "travel" },
] as const satisfies readonly { key: string; label: string; where: readonly MerchantGroup[]; category: PurchaseCategory }[];

export type BucketResult = { key: string; label: string; annualSpend: number; heldValue: number; heldBest: string | null; candidateValue: number };

export type MarketResult = {
  product: CardProduct;
  /** Extra value per year from moving the buckets where this card wins, before the fee. */
  gain: number;
  annualFee: number;
  feeWaived: boolean;
  feeNote: string;
  /** Year-one and ongoing net gain after the fee. */
  netFirstYear: number;
  netOngoing: number;
  wins: BucketResult[];
  eligible: boolean | null; // null when income unknown
};

type Card = { id: string; label: string; product: CardProduct };

function bucketValue(cards: Card[], purchase: Purchase, goal: Goal, valuations: Record<Currency, number>) {
  if (cards.length === 0) return { value: 0, best: null as string | null };
  // No promotions (they're short-lived) and no waiver scoring here: fees are handled per candidate below.
  const [top] = recommend(purchase, cards.map((c) => ({ ...c, feeAmount: 0, waiver: null, waiverDeadline: null })), [], goal, valuations);
  return { value: top.total, best: top.total > 0 ? top.label : null };
}

export function compareMarket(opts: {
  held: Card[];
  candidates: CardProduct[];
  profile: Record<string, number>;
  goal: Goal;
  valuations: Record<Currency, number>;
  monthlyIncome?: number;
  today: string;
}): MarketResult[] {
  const { held, candidates, profile, goal, valuations, monthlyIncome, today } = opts;
  const buckets = SPEND_BUCKETS.filter((b) => (profile[b.key] ?? 0) > 0).map((b) => ({
    ...b,
    purchase: { amount: profile[b.key] * 12, where: [...b.where], category: b.category, installment: false, date: today, months: 12 } satisfies Purchase,
  }));
  const heldByBucket = new Map(buckets.map((b) => [b.key, bucketValue(held, b.purchase, goal, valuations)]));

  return candidates
    .map((product): MarketResult => {
      const wins: BucketResult[] = [];
      for (const b of buckets) {
        const h = heldByBucket.get(b.key)!;
        const c = bucketValue([{ id: product.id, label: product.name, product }], b.purchase, goal, valuations);
        if (c.value > h.value) {
          wins.push({ key: b.key, label: b.label, annualSpend: b.purchase.amount, heldValue: h.value, heldBest: h.best, candidateValue: c.value });
        }
      }
      const gain = wins.reduce((s, w) => s + w.candidateValue - w.heldValue, 0);
      const routed = wins.reduce((s, w) => s + w.annualSpend, 0);

      const fee = product.annualFee.amount;
      const w = product.waiver;
      let feeWaived = fee === 0 || w.type === "free_for_life";
      let feeNote = fee === 0 ? "No annual fee" : w.type === "free_for_life" ? "Free for life" : "";
      if (!feeWaived) {
        if (w.type === "spend" && routed >= w.threshold) {
          feeWaived = true;
          feeNote = `Fee waived: the spend moved here (฿${routed.toLocaleString("en-US")}/yr) reaches ฿${w.threshold.toLocaleString("en-US")}`;
        } else if (w.type === "spend") {
          feeNote = `Fee waived at ฿${w.threshold.toLocaleString("en-US")}/yr; the spend moved here is ฿${routed.toLocaleString("en-US")}`;
        } else if (w.type === "spend_at") {
          feeNote = `Fee waived at ฿${w.threshold.toLocaleString("en-US")}/yr at specific merchants`;
        } else if (w.type === "transactions") {
          feeWaived = true;
          feeNote = `Fee waived with ${w.threshold} transactions/yr (assumed met)`;
        } else {
          feeNote = "No fee waiver";
        }
      }
      const yearlyFee = feeWaived ? 0 : fee;
      return {
        product,
        gain,
        annualFee: fee,
        feeWaived,
        feeNote,
        netFirstYear: gain - (product.annualFee.firstYearFree ? 0 : yearlyFee),
        netOngoing: gain - yearlyFee,
        wins,
        eligible: monthlyIncome && product.minIncomeMonthly ? monthlyIncome >= product.minIncomeMonthly : null,
      };
    })
    .sort((a, b) => b.netOngoing - a.netOngoing);
}
