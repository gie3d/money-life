"use server";

import { revalidatePath } from "next/cache";
import { pool } from "@/lib/db";
import { requireEditable } from "@/lib/session";
import { AUTOPAY, STATUS } from "@/lib/cards";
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
  const expires = optional(form, "expires");
  const status = text(form, "status") || "active";
  const note = optional(form, "note");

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
  return {
    values: [
      bank.slice(0, 80), name.slice(0, 80), last4, statementDay, dueDay, lastPaid, creditLimit, feeAmount, feeDate, feeWaiver,
      autopay, accountId, expires === null ? null : `${expires}-01`, status, note,
    ],
  };
}

const COLUMNS = "bank, name, last4, statement_day, due_day, last_paid, credit_limit, fee_amount, fee_date, fee_waiver, autopay, account_id, expires, status, note";

export async function createCard(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditable();
  const c = await readCard(user.id, form);
  if ("error" in c) return c;
  await pool.query(
    `INSERT INTO credit_cards (user_id, ${COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
    [user.id, ...c.values],
  );
  revalidatePath(PATH);
}

export async function updateCard(cardId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditable();
  const c = await readCard(user.id, form);
  if ("error" in c) return c;
  const sets = COLUMNS.split(", ").map((col, i) => `${col} = $${i + 3}`).join(", ");
  const { rowCount } = await pool.query(`UPDATE credit_cards SET ${sets} WHERE id = $1 AND user_id = $2`, [cardId, user.id, ...c.values]);
  if (!rowCount) return { error: "That card no longer exists." };
  revalidatePath(PATH);
}

/** Sets the last payment to `date` (today, from the page). */
export async function markCardPaid(cardId: number, date: string) {
  const user = await requireEditable();
  if (!isDate(date)) return;
  await pool.query("UPDATE credit_cards SET last_paid = $3 WHERE id = $1 AND user_id = $2", [cardId, user.id, date]);
  revalidatePath(PATH);
}

export async function deleteCard(cardId: number) {
  const user = await requireEditable();
  await pool.query("DELETE FROM credit_cards WHERE id = $1 AND user_id = $2", [cardId, user.id]);
  revalidatePath(PATH);
}
