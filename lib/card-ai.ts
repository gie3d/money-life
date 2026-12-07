// "Describe the purchase": Claude turns one sentence into the advisor's form fields; the advisor engine does the maths.
// Brought over from the credit-card-manager app.
//
// Privacy: the only thing sent to the API is the sentence the user typed (at most 300 characters), plus fixed text
// listing the catalog's merchant groups and purchase categories. This module must not import lib/data, lib/db or
// lib/session, nor take any user record: no cards, amounts, names or ids leave the server. The daily limit is checked
// by the caller and counted here by an opaque key that is never sent. The sentence itself is never logged.
import "server-only";
import { readFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { MERCHANT_GROUPS, PURCHASE_CATEGORIES, type MerchantGroup, type PurchaseCategory } from "./card-catalog/schema.ts";

// Haiku 5.5 is plenty for reading one short sentence.
const MODEL = "claude-haiku-5-5";
export const MAX_INPUT_CHARS = 300;

/**
 * The key comes from ANTHROPIC_API_KEY, or from the file named by ANTHROPIC_API_KEY_FILE (for a Docker host without
 * per-app secret settings, such as Umbrel). Read on each use, so a key put in the file works without a restart.
 */
function apiKey(): string | undefined {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;
  const file = process.env.ANTHROPIC_API_KEY_FILE;
  if (!file) return undefined;
  try {
    return readFileSync(file, "utf8").trim() || undefined;
  } catch {
    return undefined; // no file yet: AI stays off
  }
}

export function aiEnabled(): boolean {
  return !!apiKey();
}

const groupKeys = Object.keys(MERCHANT_GROUPS) as [MerchantGroup, ...MerchantGroup[]];
const categoryKeys = Object.keys(PURCHASE_CATEGORIES) as [PurchaseCategory, ...PurchaseCategory[]];

const ParsedPurchase = z.object({
  amount: z.number().describe("Price in Thai baht; 0 if not stated"),
  where: z.array(z.enum(groupKeys)).describe("Every merchant group that applies; empty if none fits"),
  category: z.enum(categoryKeys),
  installment: z.boolean().describe("True only if the user mentions installments / ผ่อน"),
  summary: z.string().describe("Short English restatement, e.g. 'iPhone at Studio7, ICONSIAM'"),
});
export type ParsedPurchase = z.infer<typeof ParsedPurchase>;

// Fixed text, the same on every request: only the catalog's own lists, nothing about the user.
const SYSTEM = `You turn a short note about a planned credit-card purchase in Thailand (English or Thai) into structured fields.
Merchant groups (pick every one that applies, or none):
${Object.entries(MERCHANT_GROUPS).map(([k, v]) => `- ${k}: ${v}`).join("\n")}
Hints: a shop inside a mall belongs to that mall's group (Studio7 at ICONSIAM → onesiam). Emporium, EmQuartier, EmSphere, Bluport, Gourmet Market, Home Fresh Mart → the_mall_group. Paragon/ICONSIAM/Siam Center/Siam Discovery → onesiam. A purchase made on a website or app → online. Paying abroad or in foreign currency → overseas_fx. GrabFood/GrabCar → grab.
Categories: ${categoryKeys.join(", ")}. Phones such as iPhone or Galaxy → smartphone.
Amounts: "29,900", "29.9k", "3หมื่น" are baht. Never invent an amount.`;

// Per-process daily counter, a simple guard against runaway cost (resets on restart).
const usage = new Map<string, number>();

export type ParseResult = { ok: true; purchase: ParsedPurchase } | { ok: false; error: string };

/**
 * `usageKey` only counts reads against `dailyLimit` (from the user's card settings; 0 turns the AI off for them).
 * Neither is sent: the request carries `text` alone.
 */
export async function parsePurchase(text: string, usageKey: string, dailyLimit: number): Promise<ParseResult> {
  const key = apiKey();
  if (!key) return { ok: false, error: "AI is not set up (no API key on the server)." };
  if (dailyLimit <= 0) return { ok: false, error: "AI reads are turned off in your card settings." };
  const input = text.trim().slice(0, MAX_INPUT_CHARS);
  if (!input) return { ok: false, error: "Describe the purchase first." };

  const used = usage.get(usageKey) ?? 0;
  if (used >= dailyLimit) return { ok: false, error: `Today's AI limit (${dailyLimit}) is reached. Change it in the card settings, or use the form below.` };
  usage.set(usageKey, used + 1);

  const client = new Anthropic({ apiKey: key });
  try {
    const response = await client.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      system: SYSTEM,
      output_config: { effort: "low", format: zodOutputFormat(ParsedPurchase) },
      messages: [{ role: "user", content: input }],
    });
    if (response.stop_reason === "refusal") return { ok: false, error: "The AI declined this one. Use the form below." };
    if (!response.parsed_output) return { ok: false, error: "Couldn't read that. Try rephrasing, or use the form below." };
    return { ok: true, purchase: response.parsed_output };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return { ok: false, error: "The API key was rejected. Check ANTHROPIC_API_KEY." };
    if (error instanceof Anthropic.RateLimitError) return { ok: false, error: "Rate limited by the API. Try again shortly." };
    if (error instanceof Anthropic.APIError) {
      console.error("[card-ai] API error", error.status, error.message);
      return { ok: false, error: `AI service error (${error.status ?? "network"}). Use the form below.` };
    }
    throw error;
  }
}
