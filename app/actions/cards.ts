"use server";

import { revalidatePath } from "next/cache";
import { pool } from "@/lib/db";
import { requireEditable } from "@/lib/session";
import { AUTOPAY, STATUS } from "@/lib/cards";
import { getProduct, MERCHANT_GROUPS } from "@/lib/card-catalog";
import { cardPrefsSchema, OFF_CARD } from "@/lib/card-prefs";
import { SPEND_BUCKETS } from "@/lib/card-market";
import type { FormState } from "./auth";

const PATH = "/spending/cards";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const optional = (form: FormData, key: string) => text(form, key) || null;
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

/** An optional amount: null when empty, NaN when it isn't a number of zero or more. */
const amount = (form: FormData, key: string) => {
  const s = text(form, key).replace(/,/g, "");
  if (s === "") return null;
  const n = Number(s);
  return n >= 0 ? n : NaN;
};

/** An optional day of the month: null when empty, NaN when it isn't 1–31. */
const dayOfMonth = (form: FormData, key: string) => {
  const s = text(form, key);
  if (s === "") return null;
  const n = Number(s);
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : NaN;
};

/** Reads and checks a card's fields. The asset it's paid from must be the user's own. */
async function readCard(userId: number, form: FormData) {
  const bank = text(form, "bank");
  const name = text(form, "name");
  const last4 = optional(form, "last4");
  const statementDay = dayOfMonth(form, "statement_day");
  const dueDay = dayOfMonth(form, "due_day");
  const lastPaid = optional(form, "last_paid");
  const creditLimit = amount(form, "credit_limit");
  const feeAmount = amount(form, "fee_amount");
  const feeDate = optional(form, "fee_date");
  const feeWaiver = optional(form, "fee_waiver");
  const autopay = text(form, "autopay") || "manual";
  const accountRaw = text(form, "account");
  const accountId = accountRaw === "" ? null : Number(accountRaw);
  const debtRaw = text(form, "debt_account");
  const debtAccountId = debtRaw === "" ? null : Number(debtRaw);
  const expires = optional(form, "expires");
  const status = text(form, "status") || "active";
  const note = optional(form, "note");
  const productId = optional(form, "product_id");
  const pointsRaw = text(form, "points_balance").replace(/,/g, "");
  const points = pointsRaw === "" ? null : Number(pointsRaw);

  if (productId !== null && !getProduct(productId)) return { error: "Pick a card from the catalog list, or none." };
  if (points !== null && !(Number.isInteger(points) && points >= 0)) return { error: "Points must be a whole number of zero or more, or left empty." };
  if (!bank) return { error: "Enter the bank." };
  if (!name) return { error: "Give the card a name, like the card type." };
  if (last4 !== null && !/^\d{4}$/.test(last4)) return { error: "Last digits must be exactly 4 numbers, or left empty. Never the full card number." };
  if (Number.isNaN(statementDay)) return { error: "The statement day must be a day of the month, 1 to 31." };
  if (Number.isNaN(dueDay)) return { error: "The due day must be a day of the month, 1 to 31." };
  if (lastPaid !== null && !isDate(lastPaid)) return { error: "Pick the last payment date, or leave it empty." };
  if (Number.isNaN(creditLimit)) return { error: "The credit limit must be a number of zero or more." };
  if (Number.isNaN(feeAmount)) return { error: "The yearly fee must be a number of zero or more." };
  if (feeDate !== null && !isDate(feeDate)) return { error: "Pick the day the yearly fee is charged, or leave it empty." };
  if (!AUTOPAY.some((a) => a.id === autopay)) return { error: "Pick how the card is paid." };
  if (expires !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(expires)) return { error: "Pick the expiry month, or leave it empty." };
  if (!STATUS.some((s) => s.id === status)) return { error: "Pick the card's status." };
  if (accountId !== null) {
    const { rowCount } = await pool.query("SELECT 1 FROM accounts WHERE id = $1 AND user_id = $2", [accountId, userId]);
    if (!rowCount) return { error: "Pick an asset from the list, or none." };
  }
  if (debtAccountId !== null) {
    const { rowCount } = await pool.query(
      "SELECT 1 FROM accounts a JOIN categories c ON c.id = a.category_id WHERE a.id = $1 AND a.user_id = $2 AND c.type = 'debt'", [debtAccountId, userId]);
    if (!rowCount) return { error: "Pick a debt from the list, or none." };
  }
  return {
    values: [
      bank.slice(0, 80), name.slice(0, 80), last4, statementDay, dueDay, lastPaid, creditLimit, feeAmount, feeDate, feeWaiver,
      autopay, accountId, expires === null ? null : `${expires}-01`, status, note, productId, points, debtAccountId,
    ],
  };
}

const COLUMNS = "bank, name, last4, statement_day, due_day, last_paid, credit_limit, fee_amount, fee_date, fee_waiver, autopay, account_id, expires, status, note, product_id, points_balance, debt_account_id";

export async function createCard(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditable();
  const c = await readCard(user.id, form);
  if ("error" in c) return c;
  await pool.query(
    `INSERT INTO credit_cards (user_id, ${COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)`,
    [user.id, ...c.values],
  );
  revalidatePath(PATH, "layout");
}

export async function updateCard(cardId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditable();
  const c = await readCard(user.id, form);
  if ("error" in c) return c;
  const sets = COLUMNS.split(", ").map((col, i) => `${col} = $${i + 3}`).join(", ");
  const { rowCount } = await pool.query(`UPDATE credit_cards SET ${sets} WHERE id = $1 AND user_id = $2`, [cardId, user.id, ...c.values]);
  if (!rowCount) return { error: "That card no longer exists." };
  revalidatePath(PATH, "layout");
}

/** Sets the last payment to `date` (today, from the page). */
export async function markCardPaid(cardId: number, date: string) {
  const user = await requireEditable();
  if (!isDate(date)) return;
  await pool.query("UPDATE credit_cards SET last_paid = $3 WHERE id = $1 AND user_id = $2", [cardId, user.id, date]);
  revalidatePath(PATH, "layout");
}

export async function deleteCard(cardId: number) {
  const user = await requireEditable();
  await pool.query("DELETE FROM credit_cards WHERE id = $1 AND user_id = $2", [cardId, user.id]);
  revalidatePath(PATH, "layout");
}

/** Logs spend on a card, toward its fee waiver. In baht, like the waiver rules. */
export async function addCardSpend(cardId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditable();
  const spentOn = text(form, "spent_on");
  const value = amount(form, "amount");
  const txRaw = text(form, "transactions");
  const transactions = txRaw === "" ? 1 : Number(txRaw);
  const group = optional(form, "merchant_group");
  const note = optional(form, "note");
  if (!isDate(spentOn)) return { error: "Pick the date." };
  if (value === null || Number.isNaN(value) || value <= 0) return { error: "Enter an amount above zero." };
  if (!(Number.isInteger(transactions) && transactions >= 1 && transactions <= 10_000)) return { error: "Purchases must be a whole number, 1 or more." };
  if (group !== null && !(group in MERCHANT_GROUPS)) return { error: "Pick where it was spent from the list, or leave it empty." };
  const { rowCount } = await pool.query(
    `INSERT INTO card_spend (card_id, spent_on, amount, transactions, merchant_group, note)
     SELECT id, $3, $4, $5, $6, $7 FROM credit_cards WHERE id = $1 AND user_id = $2`,
    [cardId, user.id, spentOn, value, transactions, group, note?.slice(0, 200) ?? null],
  );
  if (!rowCount) return { error: "That card no longer exists." };
  revalidatePath(PATH, "layout");
}

export async function deleteCardSpend(spendId: number) {
  const user = await requireEditable();
  await pool.query("DELETE FROM card_spend s USING credit_cards c WHERE s.id = $1 AND s.card_id = c.id AND c.user_id = $2", [spendId, user.id]);
  revalidatePath(PATH, "layout");
}

/** Saves the market comparison's spend settings and the advisor's point values. */
export async function saveCardPrefs(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditable();
  const buckets = new Set<string>([...SPEND_BUCKETS.map((b) => b.key), OFF_CARD]);
  const categoryBuckets: Record<string, string> = {};
  const extraSpend: Record<string, number> = {};
  const valuations: Record<string, number> = {};
  for (const [key, raw] of form.entries()) {
    const v = String(raw).trim().replace(/,/g, "");
    if (key.startsWith("cat_") && buckets.has(v)) categoryBuckets[key.slice(4)] = v;
    else if (key.startsWith("extra_") && v !== "") {
      const n = Number(v);
      if (!(n >= 0)) return { error: "Monthly amounts must be numbers of zero or more." };
      if (n > 0) extraSpend[key.slice(6)] = n;
    } else if (key.startsWith("value_") && v !== "") {
      const n = Number(v);
      if (!(n >= 0 && n <= 10)) return { error: "Point values must be between ฿0 and ฿10." };
      valuations[key.slice(6)] = n;
    }
  }
  // Only categories that are the user's own are kept.
  const { rows } = await pool.query("SELECT id FROM spending_categories WHERE user_id = $1", [user.id]);
  const own = new Set(rows.map((r) => String(r.id)));
  for (const id of Object.keys(categoryBuckets)) if (!own.has(id)) delete categoryBuckets[id];
  const aiRaw = text(form, "aiPerDay");
  const aiPerDay = aiRaw === "" ? undefined : Number(aiRaw);
  if (aiPerDay !== undefined && !(Number.isInteger(aiPerDay) && aiPerDay >= 0 && aiPerDay <= 500)) return { error: "AI reads a day must be a whole number from 0 to 500." };
  const parsed = cardPrefsSchema.safeParse({ goal: text(form, "goal") || "best", categoryBuckets, extraSpend, valuations, aiPerDay });
  if (!parsed.success) return { error: "Some settings weren't valid. Check the amounts and try again." };
  await pool.query("UPDATE users SET card_prefs = $2 WHERE id = $1", [user.id, JSON.stringify(parsed.data)]);
  revalidatePath(PATH, "layout");
}
