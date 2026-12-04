"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { pool } from "@/lib/db";
import { getPlan } from "@/lib/data";
import { requireEditable } from "@/lib/session";
import { FREQUENCIES, type Frequency, type PlanItemKind } from "@/lib/types";
import type { FormState } from "./auth";

const num = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").replace(/,/g, "").trim();
  return s === "" ? NaN : Number(s);
};
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

export async function createPlan(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditable();
  const name = String(form.get("name") ?? "").trim();
  if (!name) return { error: "Give the plan a name." };
  if (name.length > 80) return { error: "Keep the name under 80 characters." };

  const kind = form.get("kind") === "income" ? "income" : "expense";
  const { rows } = await pool.query("INSERT INTO plans (user_id, name, kind) VALUES ($1, $2, $3) RETURNING id", [user.id, name, kind]);
  // Cash and saving are the natural place to pay an expense from, so they start ticked.
  if (kind === "expense") await pool.query(
    `INSERT INTO plan_assets (plan_id, account_id)
     SELECT $1, a.id FROM accounts a JOIN categories c ON c.id = a.category_id
     WHERE a.user_id = $2 AND NOT a.archived AND c.type IN ('cash', 'saving')`,
    [rows[0].id, user.id],
  );
  revalidatePath("/", "layout");
  redirect(`/plans/${rows[0].id}`);
}

/** Renames a plan, from the pencil beside its title. */
export async function renamePlan(planId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditable();
  const name = String(form.get("name") ?? "").trim();
  if (!name || name.length > 80) return { error: "Use a name of 1 to 80 characters." };
  const { rowCount } = await pool.query("UPDATE plans SET name = $3 WHERE id = $1 AND user_id = $2", [planId, user.id, name]);
  if (!rowCount) return { error: "That plan no longer exists." };
  revalidatePath("/", "layout");
}

/** A spending plan's monthly saving. */
export async function updatePlan(planId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditable();
  const saving = form.get("saving") === "" ? 0 : num(form.get("saving"));
  if (!(saving >= 0)) return { error: "The monthly saving must be zero or more." };
  await pool.query("UPDATE plans SET monthly_saving = $3 WHERE id = $1 AND user_id = $2", [planId, user.id, saving]);
  revalidatePath("/", "layout");
}

/** Ticks an income off as received, or back. */
export async function setPlanItemDone(itemId: number, done: boolean) {
  const user = await requireEditable();
  await pool.query("UPDATE plan_items i SET done = $3 FROM plans p WHERE p.id = i.plan_id AND i.id = $1 AND p.user_id = $2", [itemId, user.id, done]);
  revalidatePath("/", "layout");
}

/** Saves the free-text notes of a plan; empty clears them. */
export async function updatePlanNotes(planId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditable();
  const notes = String(form.get("notes") ?? "").replace(/\r\n/g, "\n").trim();
  if (notes.length > 20_000) return { error: "Notes can be up to 20,000 characters." };
  const { rowCount } = await pool.query("UPDATE plans SET notes = $3 WHERE id = $1 AND user_id = $2", [planId, user.id, notes || null]);
  if (!rowCount) return { error: "That plan no longer exists." };
  revalidatePath(`/plans/${planId}`);
}

/** Puts a plan aside (or brings it back). Archived plans keep everything but leave the Plans page and the forecast. */
export async function setPlanArchived(planId: number, archived: boolean) {
  const user = await requireEditable();
  await pool.query("UPDATE plans SET archived = $3 WHERE id = $1 AND user_id = $2", [planId, user.id, archived]);
  revalidatePath("/", "layout");
}

export async function deletePlan(planId: number) {
  const user = await requireEditable();
  const { rows } = await pool.query("DELETE FROM plans WHERE id = $1 AND user_id = $2 RETURNING kind", [planId, user.id]);
  revalidatePath("/", "layout");
  redirect(rows[0]?.kind === "income" ? "/plans?tab=income" : "/plans");
}

type ItemInput = { kind: PlanItemKind; name: string; amount: number; frequency: Frequency; startDate: string; occurrences: number };

function readItem(form: FormData, kind: PlanItemKind): ItemInput | { error: string } {
  const what = kind === "income" ? "income" : "cost";
  const name = String(form.get("name") ?? "").trim();
  const amount = num(form.get("amount"));
  const frequency = String(form.get("frequency") ?? "") as Frequency;
  const startDate = String(form.get("date") ?? "");
  const count = num(form.get("occurrences"));
  if (!name || name.length > 80) return { error: `Name the ${what}, up to 80 characters.` };
  if (!(amount > 0)) return { error: "Enter the amount, more than zero." };
  if (!FREQUENCIES.some((f) => f.id === frequency)) return { error: "Pick how often it is paid." };
  if (!isDate(startDate)) return { error: "Pick a date." };
  if (frequency !== "once" && !(Number.isInteger(count) && count >= 1 && count <= 600)) {
    return { error: "Enter how many payments, from 1 to 600." };
  }
  return { kind, name, amount, frequency, startDate, occurrences: frequency === "once" ? 1 : count };
}

export async function addPlanItem(planId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditable();
  const plan = await getPlan(user.id, planId);
  if (!plan) return { error: "That plan no longer exists." };
  const it = readItem(form, plan.kind === "income" ? "income" : "cost");
  if ("error" in it) return it;

  await pool.query(
    "INSERT INTO plan_items (plan_id, kind, name, amount, frequency, start_date, occurrences) VALUES ($1, $7, $2, $3, $4, $5, $6)",
    [planId, it.name, it.amount, it.frequency, it.startDate, it.occurrences, it.kind],
  );
  revalidatePath("/", "layout");
}

export async function updatePlanItem(itemId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditable();
  // An item keeps the kind of the plan it is in.
  const own = await pool.query("SELECT i.kind FROM plan_items i JOIN plans p ON p.id = i.plan_id WHERE i.id = $1 AND p.user_id = $2", [itemId, user.id]);
  if (!own.rowCount) return { error: "That item no longer exists." };
  const it = readItem(form, own.rows[0].kind as PlanItemKind);
  if ("error" in it) return it;

  const { rowCount } = await pool.query(
    `UPDATE plan_items i SET name = $3, amount = $4, frequency = $5, start_date = $6, occurrences = $7
     FROM plans p WHERE i.id = $1 AND p.id = i.plan_id AND p.user_id = $2`,
    [itemId, user.id, it.name, it.amount, it.frequency, it.startDate, it.occurrences],
  );
  if (!rowCount) return { error: "That item no longer exists." };
  revalidatePath("/", "layout");
}

export async function deletePlanItem(itemId: number) {
  const user = await requireEditable();
  await pool.query("DELETE FROM plan_items i USING plans p WHERE i.id = $1 AND p.id = i.plan_id AND p.user_id = $2", [itemId, user.id]);
  revalidatePath("/", "layout");
}

/** Replaces the set of assets paying for a plan with the ticked ones (only the user's own). */
export async function setPlanAssets(planId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditable();
  if (!(await getPlan(user.id, planId))) return { error: "That plan no longer exists." };
  const ids = form.getAll("asset").map(Number).filter(Number.isInteger);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM plan_assets WHERE plan_id = $1", [planId]);
    await client.query(
      "INSERT INTO plan_assets (plan_id, account_id) SELECT $1, id FROM accounts WHERE user_id = $2 AND id = ANY($3::bigint[])",
      [planId, user.id, ids],
    );
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
  revalidatePath("/", "layout");
}

/**
 * Replaces where an income plan's money goes with the rows sent: `target`, `mode` and `value`, one of each per row,
 * in order. A target is an asset id, or "p" and a spending plan's id. Rows with no target and no value are skipped;
 * only the user's own assets and expense plans count. `done` ("1" or "") says, per row, that its money has been sent.
 * `default` is the asset that gets what's left.
 */
export async function setPlanAllocations(planId: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireEditable();
  const plan = await getPlan(user.id, planId);
  if (!plan || plan.kind !== "income") return { error: "That plan no longer exists." };
  const targets = form.getAll("target").map(String);
  const modes = form.getAll("mode").map(String);
  const values = form.getAll("value");
  const dones = form.getAll("done").map(String);

  const rows: { accountId: number | null; planId: number | null; mode: "amount" | "percent"; value: number; done: boolean }[] = [];
  for (let i = 0; i < targets.length; i++) {
    const toPlan = targets[i].startsWith("p");
    const id = Number(toPlan ? targets[i].slice(1) : targets[i]);
    const value = num(values[i] ?? null);
    if (!targets[i] && Number.isNaN(value)) continue;
    const mode = modes[i] === "percent" ? "percent" : "amount";
    if (!Number.isInteger(id) || id <= 0) return { error: `Pick an asset or plan for row ${i + 1}.` };
    if (!(value > 0)) return { error: `Enter more than zero for row ${i + 1}.` };
    if (mode === "percent" && value > 100) return { error: `A share can be at most 100% (row ${i + 1}).` };
    rows.push({ accountId: toPlan ? null : id, planId: toPlan ? id : null, mode, value, done: dones[i] === "1" });
  }
  if (rows.length > 100) return { error: "Up to 100 targets." };
  const fallback = form.get("default") ? Number(form.get("default")) : null;
  if (fallback !== null && !Number.isInteger(fallback)) return { error: "Pick the asset for what's left." };

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM plan_allocations WHERE plan_id = $1", [planId]);
    await client.query(
      "UPDATE plans SET default_account_id = (SELECT id FROM accounts WHERE id = $3 AND user_id = $2) WHERE id = $1 AND user_id = $2",
      [planId, user.id, fallback],
    );
    for (const [i, r] of rows.entries()) {
      if (r.planId !== null) await client.query(
        `INSERT INTO plan_allocations (plan_id, target_plan_id, mode, value, position, done)
         SELECT $1, id, $3, $4, $5, $7 FROM plans WHERE id = $2 AND user_id = $6 AND kind = 'expense'`,
        [planId, r.planId, r.mode, r.value, i, user.id, r.done],
      );
      else await client.query(
        "INSERT INTO plan_allocations (plan_id, account_id, mode, value, position, done) SELECT $1, id, $3, $4, $5, $7 FROM accounts WHERE id = $2 AND user_id = $6",
        [planId, r.accountId, r.mode, r.value, i, user.id, r.done],
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
  revalidatePath(`/plans/${planId}`);
}
