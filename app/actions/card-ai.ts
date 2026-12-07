"use server";

import { redirect } from "next/navigation";
import { parsePurchase } from "@/lib/card-ai";
import { GOALS } from "@/lib/card-prefs";
import { bangkokToday } from "@/lib/cards";
import { getCardPrefs } from "@/lib/data";
import { requireUser } from "@/lib/session";

export type DescribeState = { error?: string; text?: string } | undefined;

/**
 * Reads one sentence with Claude, then opens the advisor with the fields filled in. Only the sentence goes to the AI:
 * the user's settings are read here just for the daily limit and stay on the server.
 */
export async function describePurchase(_: DescribeState, form: FormData): Promise<DescribeState> {
  const user = await requireUser();
  const text = String(form.get("text") ?? "");
  const goal = String(form.get("goal") ?? "");
  const prefs = await getCardPrefs(user.id);
  const result = await parsePurchase(text, `${user.id}:${bangkokToday()}`, prefs.aiPerDay);
  if (!result.ok) return { error: result.error, text };

  const p = result.purchase;
  const q = new URLSearchParams();
  if (p.amount > 0) q.set("amount", String(Math.round(p.amount * 100) / 100));
  q.set("category", p.category);
  for (const w of p.where) q.append("where", w);
  if (p.installment) q.set("installment", "1");
  if (goal in GOALS) q.set("goal", goal);
  q.set("read", p.summary.slice(0, 120));
  redirect(`/spending/cards/advisor?${q}`);
}
