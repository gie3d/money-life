export type User = {
  id: number; email: string; name: string;
  /** What amounts are shown in: the chosen currency, or "BTC" while BTC Standard is on. */
  currency: string;
  /** The chosen currency, which amounts are typed in even while BTC Standard shows them in BTC. */
  baseCurrency: string;
  /** True while amounts are converted to BTC for display. */
  btcStandard: boolean;
  /** Can list and remove users. Only set with SQL on the server (see db/042_admin.sql). */
  isAdmin: boolean;
};

export type Account = {
  id: number;
  name: string;
  categoryId: number;
  categoryName: string;
  categoryColor: string;
  /** From its category: cash, saving and debt track a balance, investment tracks trades. */
  type: string;
  liquidity: string;
  archived: boolean;
  /** Free text about the asset, in Markdown. */
  notes: string | null;
  /** Web page or JSON API to look up the latest price of one unit (investments). */
  priceUrl: string | null;
  /** How to find the price in it: a dot path into JSON, or a regex whose first group is the price. Empty: guess. */
  priceExtract: string | null;
};

export type Entry = {
  id: number;
  accountId: number;
  /** ISO date, yyyy-mm-dd. */
  date: string;
  value: number;
  /** Net money paid in since the previous entry; negative for a withdrawal. */
  contribution: number;
  /** Cost of what is held on that date; set for investments, absent for a plain balance. */
  cost?: number;
  /** Units held on that date; set for investments, absent for a plain balance. */
  units?: number;
  note: string | null;
};

export type Trade = {
  id: number;
  accountId: number;
  date: string;
  side: "buy" | "sell";
  quantity: number;
  /** Price of one unit. */
  price: number;
  /** Trading fee for the whole trade, in the user's currency. */
  fee: number;
  note: string | null;
  /**
   * Set when this trade is worked out from a "Total" entry rather than entered as a buy or sale:
   * after it the holding is `units` units costing `cost`. `cash` is the money that moved: paid in for a
   * buy (the rise in cost), received for a sale (the units sold at `price`).
   */
  total?: { id: number; units: number; cost: number; cash: number };
  /**
   * Set when this trade is one side of a transfer between two assets: `units` moved (plus `fee` units lost on
   * the way, taken from the sender) with `cost` of their cost; `feeCost` is the cost of the fee units.
   */
  transfer?: { id: number; direction: "in" | "out"; otherAccountId: number; units: number; fee: number; cost: number; feeCost: number };
};

/** Units moved from one asset to another on a date, with an optional fee in units taken from the sender. */
export type Transfer = { id: number; fromAccountId: number; toAccountId: number; date: string; units: number; fee: number; note: string | null };

/** A "Total" entry: at the end of `date` the holding was `units` units that had cost `cost`, at `price` a unit. */
export type Total = { id: number; accountId: number; date: string; units: number; cost: number; price: number; note: string | null };

export type PricePoint = { id: number; accountId: number; date: string; price: number };

/** Investments are tracked by trades; cash and saving by balance alone. */
export const isInvestment = (a: { type: string }) => a.type === "investment";

/**
 * Debts are tracked as a balance, but stored as what they add to net worth: what is owed, as a negative value. Forms
 * ask for (and show) the amount owed, a positive number; `owedToValue` and `valueToOwed` turn one into the other.
 */
export const isDebt = (a: { type: string }) => a.type === "debt";
export const owedToValue = (owed: number) => (owed === 0 ? 0 : -owed);
export const valueToOwed = (value: number) => (value === 0 ? 0 : -value);

export type Category = {
  id: number; name: string; type: string; color: string;
  /** The share of the total value aimed for, 0 to 1; null for no target. */
  target: number | null;
};

/** Swatches offered for a category (25); any hex colour is also accepted. Mid-tone, so they hold on white and on black. */
export const CATEGORY_COLORS = [
  // Rows of five in the picker. The first ten are what new categories are given, in this order.
  "#fd6217", "#0a84ff", "#30b455", "#af52de", "#e0a800",
  "#ff375f", "#32aadf", "#8e8e93", "#00a693", "#7c5cff",
  "#c2410c", "#1d4ed8", "#15803d", "#7e22ce", "#a16207",
  "#fb923c", "#60a5fa", "#4ade80", "#c084fc", "#facc15",
  "#be123c", "#0891b2", "#64748b", "#65a30d", "#92400e",
] as const;

export const HEX = /^#[0-9a-fA-F]{6}$/;

/** The first swatch no category uses yet, or else the swatches again in turn. */
export const nextColor = (used: string[]) =>
  CATEGORY_COLORS.find((c) => !used.some((u) => u.toLowerCase() === c)) ?? CATEGORY_COLORS[used.length % CATEGORY_COLORS.length];

/** Created for every new user; they can rename or remove them. */
export const STARTER_CATEGORIES = [
  { name: "Cash & deposits", type: "cash" },
  { name: "Savings", type: "saving" },
  { name: "Stocks", type: "investment" },
  { name: "Funds", type: "investment" },
  { name: "Bonds", type: "investment" },
  { name: "Gold", type: "investment" },
  { name: "Crypto", type: "investment" },
  { name: "Real estate", type: "investment" },
  { name: "Debts", type: "debt" },
] as const;

export const TYPES = [
  { id: "cash", label: "Cash" },
  { id: "saving", label: "Saving" },
  { id: "investment", label: "Investment" },
  { id: "debt", label: "Debt" },
] as const;

/** How fast an asset can be turned into cash, fastest first. */
export const LIQUIDITY = [
  { id: "immediate", label: "Immediately" },
  { id: "days", label: "Days" },
  { id: "months", label: "Months" },
  { id: "years", label: "Years" },
  { id: "retirement", label: "Retirement" },
] as const;

/**
 * How long an asset can go without a new value before Home reminds you, by liquidity: cash moves often, while a house
 * or a pension is usually valued about once a year (so it's only due a little after a year).
 */
export const REMIND_AFTER_DAYS: Record<(typeof LIQUIDITY)[number]["id"], number> = {
  immediate: 45,
  days: 45,
  months: 92,
  years: 395,
  retirement: 395,
};

export const remindAfterDays = (liquidity: string) => REMIND_AFTER_DAYS[liquidity as keyof typeof REMIND_AFTER_DAYS] ?? 45;

export const labelOf = (list: readonly { id: string; label: string }[], id: string) =>
  list.find((x) => x.id === id)?.label ?? id;

export const CURRENCIES = ["THB", "USD", "EUR", "GBP", "JPY", "SGD", "AUD", "CAD"] as const;

/** An expense plan holds costs (a car, a trip); an income plan holds money coming in (a salary, a bonus). */
export type PlanKind = "expense" | "income";

export type Plan = {
  id: number;
  kind: PlanKind;
  name: string;
  monthlySaving: number;
  /** Free text about the plan, in Markdown. */
  notes: string | null;
  /** Put aside: kept, but off the Plans page and out of the forecast. */
  archived: boolean;
  /** Income plans: the asset that gets whatever "Where it goes" leaves over; null when not picked. */
  defaultAccountId: number | null;
};

export const FREQUENCIES = [
  { id: "once", label: "One time" },
  { id: "monthly", label: "Every month" },
  { id: "yearly", label: "Every year" },
] as const;

export type Frequency = (typeof FREQUENCIES)[number]["id"];

/** A plan's items are what it costs, or money expected in (a bonus, a salary). */
export type PlanItemKind = "cost" | "income";

export type PlanItem = {
  id: number;
  planId: number;
  kind: PlanItemKind;
  name: string;
  amount: number;
  frequency: Frequency;
  /** ISO date of the first (or only) payment. */
  startDate: string;
  /** How many payments, counting the first. Always 1 for a one-time cost. */
  occurrences: number;
  /** Ticked off: an income that has been received. */
  done: boolean;
};

/** Where part of an income plan's money is meant to go: a fixed amount, or a percentage of the plan's total income. */
export type PlanAllocation = {
  id: number;
  /** The asset it goes to, or null when it goes to a spending plan instead. */
  accountId: number | null;
  /** The spending (expense) plan it pays towards, or null for an asset. */
  targetPlanId: number | null;
  mode: "amount" | "percent";
  value: number;
  /** Ticked off: the money has been sent there. */
  done: boolean;
};

/** A regular bill. Payments fall every `everyMonths` months from `firstDue`, until `endDate` if set. */
export type Bill = {
  id: number;
  name: string;
  amount: number;
  everyMonths: number;
  firstDue: string;
  endDate: string | null;
  group: string;
  /** The asset it is paid from, if chosen. */
  accountId: number | null;
  note: string | null;
  /** What-if: a planned new amount, or null to keep the current one. */
  planAmount: number | null;
  /** What-if: drop the bill from the planned total. */
  planDrop: boolean;
  /** Saved toward month by month in the asset it's paid from, and counted as spending when it's paid. */
  saveUp: boolean;
};

/** A credit card kept for reference: never its full number. Days are days of the month. */
export type CreditCard = {
  id: number;
  bank: string;
  name: string;
  last4: string | null;
  statementDay: number | null;
  dueDay: number | null;
  lastPaid: string | null;
  creditLimit: number | null;
  feeAmount: number | null;
  /** One day the yearly fee is charged; it comes back every year. */
  feeDate: string | null;
  /** What waives the yearly fee, as the bank puts it. */
  feeWaiver: string | null;
  autopay: "manual" | "full" | "minimum";
  /** The asset it is paid from, if chosen. */
  accountId: number | null;
  /** The debt that holds its balance (what's owed on it), if chosen. */
  debtAccountId: number | null;
  /** The card's expiry month, as yyyy-mm. */
  expires: string | null;
  status: "active" | "cancel" | "closed";
  note: string | null;
  /** The product in the card catalog (lib/card-catalog), if the card is one it knows. */
  productId: string | null;
  pointsBalance: number | null;
};

/** Something put on a card, logged only to follow its fee waiver. Always in baht, like the catalog's rules. */
export type CardSpend = {
  id: number;
  cardId: number;
  spentOn: string;
  amount: number;
  /** How many purchases this entry stands for. */
  transactions: number;
  merchantGroup: string | null;
  note: string | null;
};

/** Money to build up by a date. The assets in `accountIds` count towards it; the plan is in its versions. */
export type Goal = {
  id: number;
  name: string;
  kind: "retirement" | "other";
  birthDate: string | null;
  retireAge: number | null;
  notes: string | null;
  accountIds: number[];
};

/** One version of a goal's plan. Rates are fractions (0.06 for 6%). */
export type GoalVersion = {
  id: number;
  goalId: number;
  startDate: string;
  startValue: number;
  targetDate: string;
  targetMode: "amount" | "spending";
  /** The amount to have on the target date (amount mode). */
  targetAmount: number | null;
  /** Monthly spending in retirement in money of the start date (spending mode). */
  monthlySpending: number | null;
  withdrawalRate: number;
  expectedReturn: number;
  inflation: number;
  monthlyContribution: number;
  /** Yearly rise of the monthly contribution. */
  contributionGrowth: number;
  note: string | null;
  createdAt: string;
  /** Each asset's own start value, expected yearly rate and monthly amount; empty for a plan made as one pot. */
  assets: { accountId: number; startValue: number; rate: number; monthly: number; join?: { k: number; value: number; date: string } }[];
};

/** The moods an entry can be marked with, from good to hard. */
export const MOODS = [
  { id: "great", emoji: "😄", label: "Great" },
  { id: "good", emoji: "🙂", label: "Good" },
  { id: "okay", emoji: "😐", label: "Okay" },
  { id: "worried", emoji: "😟", label: "Worried" },
  { id: "hard", emoji: "😣", label: "Hard" },
] as const;

export type JournalEntry = {
  id: number;
  /** The start of the period it is about. */
  date: string;
  /** The end of the period; null means up to today. */
  endDate: string | null;
  title: string;
  mood: string | null;
  /** Markdown. */
  body: string;
  /** The assets it is about; none means everything. */
  accountIds: number[];
  /** The day it was written, and the day it was last changed (yyyy-mm-dd, UTC like the app's "today"). */
  writtenOn: string;
  updatedOn: string;
};

/** A category of everyday spending, the user's own. An archived one is off the list but keeps its past months. */
/** How necessary an everyday category is: a must can't be skipped, a need matters but has room, a want is a choice. */
export type Tier = "must" | "need" | "want";

export type SpendingCategory = { id: number; name: string; position: number; archived: boolean; tier: Tier | null };

/** What one everyday category came to in one month ("2026-11"). */
/** What came in during one month (yyyy-mm). */
export type MonthlyIncome = { month: string; amount: number };
export type MonthlySpending = { categoryId: number; month: string; amount: number };

/** A remark on one everyday category in one month ("2026-11"). */
export type MonthlyNote = { categoryId: number; month: string; note: string };

/** Something spent on a hobby: a trip, a gadget, gear. */
export type Spending = {
  id: number;
  date: string;
  amount: number;
  /** The hobby, e.g. Travel. */
  category: string;
  /** What it was, e.g. Trip to Japan. */
  name: string | null;
  /** How it felt to spend on it; plain text, line breaks kept. */
  note: string | null;
};
