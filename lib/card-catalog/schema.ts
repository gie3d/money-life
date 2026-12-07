import { z } from "zod";

/** Merchant groups used by bonuses, discounts and waiver rules. */
export const MERCHANT_GROUPS = {
  onesiam: "ONESIAM malls (Siam Paragon, Siam Center, Siam Discovery, ICONSIAM, ICS, Siam Premium Outlets)",
  the_mall_group: "The Mall Group (The Mall, Emporium, EmQuartier, EmSphere, Bluport, Gourmet Market, Home Fresh Mart)",
  power_mall: "Power Mall",
  grab: "Grab (rides, GrabFood, GrabMart, GrabExpress)",
  airasia: "AirAsia (airasia.com, AirAsia MOVE)",
  thai_airways: "Thai Airways / Royal Orchid Holidays / THAI Shop",
  overseas_fx: "Overseas spend in foreign currency",
  online: "Online spend (Thai-registered merchants)",
  dining: "Dining",
  department_store: "Department stores / fashion",
} as const;
export type MerchantGroup = keyof typeof MERCHANT_GROUPS;
const merchantGroup = z.enum(Object.keys(MERCHANT_GROUPS) as [MerchantGroup, ...MerchantGroup[]]);

/** Reward currencies and what they can become. */
export const CURRENCIES = {
  rop_mile: "Royal Orchid Plus mile",
  airasia_point: "AirAsia point",
  flyerbonus_point: "Bangkok Airways FlyerBonus point",
  thb: "Thai baht (cash back / statement credit / coupon)",
  uob_rewards: "UOB Rewards point",
  k_point: "KBank K Point",
  m_point: "M Point (The Mall Group)",
  ktc_rop_point: "KTC ROP point",
  thai_amex_point: "THAI Amex Platinum point",
} as const;
export type Currency = keyof typeof CURRENCIES;
const currency = z.enum(Object.keys(CURRENCIES) as [Currency, ...Currency[]]);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const source = z.object({ title: z.string(), url: z.url() });

export const confidence = z.enum(["official", "third_party", "conflict", "user_confirmed", "unknown"]);
export type Confidence = z.infer<typeof confidence>;

const waiver = z.discriminatedUnion("type", [
  z.object({ type: z.literal("none"), note: z.string().optional() }),
  z.object({ type: z.literal("free_for_life"), note: z.string().optional() }),
  z.object({ type: z.literal("spend"), threshold: z.number().positive(), note: z.string().optional() }),
  z.object({
    type: z.literal("spend_at"),
    threshold: z.number().positive(),
    merchantGroups: z.array(merchantGroup).min(1),
    note: z.string().optional(),
  }),
  z.object({ type: z.literal("transactions"), threshold: z.number().int().positive(), note: z.string().optional() }),
]);
export type WaiverRule = z.infer<typeof waiver>;

const cap = z
  .object({
    period: z.enum(["cycle", "month", "year"]),
    spend: z.number().positive().optional(), // max spend that earns the bonus
    points: z.number().positive().optional(), // max bonus points
    shared: z.string().optional(), // bonuses with the same key share one cap
  })
  .refine((c) => c.spend !== undefined || c.points !== undefined, "cap needs spend or points");

const bonus = z.object({
  label: z.string(),
  multiplier: z.number().positive(), // total multiplier incl. base (3 = 3x)
  merchantGroups: z.array(merchantGroup).min(1),
  cap: cap.optional(),
  minSpend: z.object({ amount: z.number(), per: z.enum(["slip", "month", "cycle"]) }).optional(),
  validFrom: isoDate.optional(),
  validTo: isoDate.optional(),
  confidence,
});

const redemption = z.object({
  to: currency,
  points: z.number().positive(), // spend this many reward points...
  get: z.number().positive(), // ...to receive this many units of `to`
  minPoints: z.number().positive().optional(),
  label: z.string().optional(), // e.g. "Pay with Points on THAI only"
  validFrom: isoDate.optional(),
  validTo: isoDate.optional(),
  confidence,
});

const merchantDiscount = z.object({
  label: z.string(),
  percent: z.number().positive(),
  merchantGroups: z.array(merchantGroup).min(1),
  exclusions: z.array(z.string()).default([]),
  combinableWithPromos: z.boolean(),
  confidence,
});

export const cardProduct = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  issuer: z.enum(["UOB", "KBank", "BBL", "KTC", "SCB", "Krungsri", "ttb", "Amex", "Other"]),
  name: z.string(),
  network: z.enum(["Visa", "Mastercard", "JCB", "Amex", "UnionPay"]).optional(),
  annualFee: z.object({
    amount: z.number().nonnegative(), // THB incl. VAT where known
    vatIncluded: z.boolean(),
    firstYearFree: z.boolean(),
    confidence,
  }),
  waiver: waiver.and(z.object({ confidence })),
  rewardCurrency: currency,
  earn: z.object({
    base: z.object({
      spendPer: z.number().positive(), // THB per...
      points: z.number().positive(), // ...this many points
      rounding: z.enum(["per_transaction_floor", "per_cycle_floor", "unknown"]),
      confidence,
    }),
    bonuses: z.array(bonus).default([]),
    exclusions: z.array(z.string()).default([]),
  }),
  redemptions: z.array(redemption).default([]),
  merchantDiscounts: z.array(merchantDiscount).default([]),
  minIncomeMonthly: z.number().optional(),
  notes: z.array(z.string()).default([]),
  sources: z.array(source).min(1),
  lastVerified: isoDate,
});

export type CardProduct = z.infer<typeof cardProduct>;

/** What is being bought (promotions often target a product category). */
export const PURCHASE_CATEGORIES = {
  general: "General shopping",
  smartphone: "Smartphone",
  electronics: "Electronics / IT",
  dining: "Food & dining",
  travel: "Flights / hotels",
  grocery: "Groceries",
  fuel: "Fuel",
} as const;
export type PurchaseCategory = keyof typeof PURCHASE_CATEGORIES;
const purchaseCategory = z.enum(Object.keys(PURCHASE_CATEGORIES) as [PurchaseCategory, ...PurchaseCategory[]]);

export const promotion = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  // "cashback" is scored; "info" is shown when it matches but not counted (e.g. needs points to be redeemed).
  kind: z.enum(["cashback", "info"]),
  eligibleProducts: z.array(z.string()).optional(), // product ids; omitted = every card of `issuer`
  issuer: z.string(),
  categories: z.array(purchaseCategory).optional(), // omitted = any category
  merchantGroups: z.array(merchantGroup).optional(), // omitted = anywhere (subject to `shops`)
  shops: z.array(z.string()).default([]), // participating shops, shown as a condition
  requiresInstallment: z.boolean().default(false),
  minSpend: z.number().nonnegative().default(0),
  cashbackPercent: z.number().nonnegative().default(0),
  cashbackCap: z.number().positive().optional(),
  registration: z.string().optional(),
  validFrom: isoDate,
  validTo: isoDate,
  notes: z.array(z.string()).default([]),
  confidence,
  sources: z.array(source).min(1),
});
export type Promotion = z.infer<typeof promotion>;
