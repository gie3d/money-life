// The card advisor's and market comparison's settings, kept in users.card_prefs. Checked on every read, so a bad stored
// value falls back to defaults instead of breaking a page.
import { z } from "zod";
import { DEFAULT_VALUATIONS, type Goal } from "./card-advisor.ts";
import type { Currency } from "./card-catalog/schema.ts";
import { SPEND_BUCKETS } from "./card-market.ts";

/** Currencies the user can value: the ones cards redeem into. Reward points are valued through these. */
export const ADJUSTABLE_VALUATIONS = {
  rop_mile: { label: "Royal Orchid Plus mile", hint: "Typical ฿0.30–0.60; business-class awards are at the top end." },
  airasia_point: { label: "AirAsia point", hint: "Usually ฿0.05–0.10." },
  flyerbonus_point: { label: "Bangkok Airways FlyerBonus point", hint: "Usually ฿0.20–0.40." },
} as const satisfies Partial<Record<Currency, unknown>>;
type Adjustable = keyof typeof ADJUSTABLE_VALUATIONS;

export const GOALS: Record<Goal, string> = {
  best: "Best overall value",
  rop: "Royal Orchid Plus miles",
  cash: "Cash and discounts only",
};

export type BucketKey = (typeof SPEND_BUCKETS)[number]["key"];
const bucketKeys = SPEND_BUCKETS.map((b) => b.key) as [BucketKey, ...BucketKey[]];
/** An everyday category that never goes on a card (rent by transfer, cash at the market). */
export const OFF_CARD = "none";

const money = z.number().nonnegative().max(100_000_000);

export const cardPrefsSchema = z.object({
  valuations: z.partialRecord(z.enum(Object.keys(ADJUSTABLE_VALUATIONS) as [Adjustable, ...Adjustable[]]), z.number().min(0).max(10)).default({}),
  goal: z.enum(["best", "rop", "cash"]).default("best"),
  /** Everyday category id → the kind of card spend it is. A category not listed counts as "Everyday / other". */
  categoryBuckets: z.record(z.string(), z.enum([...bucketKeys, OFF_CARD])).default({}),
  /** Monthly spend that isn't an everyday category, such as flights. */
  extraSpend: z.partialRecord(z.enum(bucketKeys), money).default({}),
  /** How many purchases a day may be read by the AI ("Describe the purchase"); 0 turns it off. */
  aiPerDay: z.number().int().min(0).max(500).default(50),
});
export type CardPrefs = z.infer<typeof cardPrefsSchema>;

export function readCardPrefs(raw: unknown): CardPrefs {
  const parsed = cardPrefsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : cardPrefsSchema.parse({});
}

export const valuationsFor = (prefs: CardPrefs): Record<Currency, number> => ({ ...DEFAULT_VALUATIONS, ...prefs.valuations });

/** The months a monthly average is taken over: the last `count` months before `thisMonth` that have anything recorded. */
export function averageMonths(rows: { month: string }[], thisMonth: string, count = 3): string[] {
  return [...new Set(rows.map((r) => r.month))].filter((m) => m < thisMonth).sort().slice(-count);
}

/**
 * Monthly spend per kind of card spend: each everyday category's average over `months`, put where `categoryBuckets`
 * says, plus `extraSpend`. Also returns each category's average, for showing next to it.
 */
export function spendProfile(
  categories: { id: number }[],
  rows: { categoryId: number; month: string; amount: number }[],
  months: string[],
  prefs: CardPrefs,
): { profile: Record<string, number>; averages: Map<number, number> } {
  const averages = new Map<number, number>();
  const profile: Record<string, number> = {};
  for (const c of categories) {
    const sum = rows.filter((r) => r.categoryId === c.id && months.includes(r.month)).reduce((s, r) => s + r.amount, 0);
    const avg = months.length ? sum / months.length : 0;
    averages.set(c.id, avg);
    const bucket = prefs.categoryBuckets[String(c.id)] ?? "general";
    if (bucket !== OFF_CARD && avg > 0) profile[bucket] = (profile[bucket] ?? 0) + avg;
  }
  for (const [key, amount] of Object.entries(prefs.extraSpend)) if (amount) profile[key] = (profile[key] ?? 0) + amount;
  return { profile, averages };
}
