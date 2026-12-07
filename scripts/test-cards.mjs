// node --experimental-strip-types scripts/test-cards.mjs
// The card catalog, fee-waiver progress, the "which card?" engine and the market comparison (ported from the
// credit-card-manager app's tests), plus the money-life parts: the fee window from a fee date and the spend profile.
import assert from "node:assert/strict";
import { CATALOG, getProduct, PROMOTIONS } from "../lib/card-catalog/index.ts";
import { describeWaiver, feeWindow, waiverProgress } from "../lib/card-waiver.ts";
import { bestRedemption, DEFAULT_VALUATIONS, earnPoints, recommend } from "../lib/card-advisor.ts";
import { compareMarket } from "../lib/card-market.ts";
import { averageMonths, readCardPrefs, spendProfile } from "../lib/card-prefs.ts";

const near = (a, b, eps = 0.5) => assert.ok(Math.abs(a - b) < eps, `${a} !~ ${b}`);
const P = (id) => getProduct(id);

// Catalog: every file validates, ids are unique, the confirmed 1:1 ROP rate is kept.
assert.equal(CATALOG.length, 10);
assert.equal(new Set(CATALOG.map((c) => c.id)).size, CATALOG.length);
const rop = P("uob-rop-select").redemptions.find((r) => r.to === "rop_mile");
assert.equal(rop.get / rop.points, 1);
assert.equal(rop.confidence, "user_confirmed");
assert.equal(getProduct(null), undefined);

// Fee window: the year up to the next fee date.
assert.deepEqual(feeWindow("2027-03-15"), { start: "2026-03-15", deadline: "2027-03-15" });

// Waiver progress: spend inside the window only.
const window = { start: "2026-03-01", deadline: "2027-03-01" };
const e = (spentOn, amount, merchantGroup = null, transactions = 1) => ({ spentOn, amount, merchantGroup, transactions });
let p = waiverProgress({ type: "spend", threshold: 60000 }, [e("2026-02-28", 99999), e("2026-03-01", 20000), e("2026-12-07", 10000), e("2027-03-01", 5000)], window);
assert.equal(p.current, 30000); assert.equal(p.remaining, 30000); assert.equal(p.met, false);
// Only the named merchant groups count for spend_at.
p = waiverProgress({ type: "spend_at", threshold: 30000, merchantGroups: ["onesiam"] }, [e("2026-12-07", 29900, "onesiam"), e("2026-12-08", 5000, "the_mall_group")], window);
assert.equal(p.current, 29900); assert.equal(p.remaining, 100);
// Transactions, with one entry standing for several.
p = waiverProgress({ type: "transactions", threshold: 12 }, [e("2026-05-01", 500, null, 10), e("2026-06-01", 100), e("2026-07-01", 100)], window);
assert.equal(p.unit, "transactions"); assert.equal(p.current, 12); assert.equal(p.met, true);
assert.equal(waiverProgress({ type: "free_for_life" }, [], window), null);
assert.equal(describeWaiver({ type: "none" }), null);

// Earning points.
const purchase = (o) => ({ amount: 1000, where: [], category: "general", installment: false, date: "2026-12-07", ...o });
assert.equal(earnPoints(P("uob-rop-select"), 29900, purchase({})).points, 1495);
assert.equal(earnPoints(P("kbank-onesiam-signature"), 49, purchase({})).points, 1);
assert.equal(earnPoints(P("uob-grab"), 6000, purchase({ where: ["grab"] })).points, 240 + 1800); // 10x capped at ฿5,000
assert.equal(earnPoints(P("bbl-airasia"), 50000, purchase({ where: ["airasia"] })).points, 2500 + 1000); // max 1,000 bonus points
assert.equal(earnPoints(P("bbl-airasia"), 20000, purchase({ where: ["overseas_fx"], date: "2027-08-01" })).points, 1000); // bonus expired

// Redemptions.
const r = bestRedemption(P("uob-rop-select"), "2026-12-07", "best");
assert.equal(r.r.to, "rop_mile"); near(r.perPoint, 0.4, 1e-9);
assert.equal(bestRedemption(P("uob-rop-select"), "2026-12-07", "cash").r.to, "thb");
assert.equal(bestRedemption(P("bbl-airasia"), "2026-12-07", "rop"), null);
assert.ok(bestRedemption(P("uob-grab"), "2027-01-01", "cash").perPoint < bestRedemption(P("uob-grab"), "2026-12-31", "cash").perPoint);

// Recommend: iPhone ฿29,900 on installments at ONESIAM.
const card = (id, waiver = null) => ({ id, label: P(id).name, product: P(id), feeAmount: P(id).annualFee.amount, waiver, waiverDeadline: null });
const ALL = ["uob-rop-select", "uob-grab", "kbank-onesiam-signature", "kbank-platinum", "bbl-airasia", "bbl-m-live-platinum"];
const iphone = purchase({ amount: 29900, category: "smartphone", installment: true, where: ["onesiam"] });
let res = recommend(iphone, ALL.map((id) => card(id)), PROMOTIONS, "best");
assert.equal(res[0].cardId, "uob-rop-select");
near(res[0].total, 1196 + 598, 1);
assert.ok(res[0].conditions.some((c) => c.includes("18ND")));
assert.ok(res[0].lines.some((l) => l.detail === "≈ 1,495 ROP miles"));
const onesiam = res.find((x) => x.cardId === "kbank-onesiam-signature");
near(onesiam.lines.find((l) => l.label.includes("promo")).value, 897, 1);
assert.equal(onesiam.waiverNote, null);
assert.equal(res.find((x) => x.cardId === "bbl-m-live-platinum").info.length, 1);
// Finishing the ONESIAM waiver makes it the best card.
res = recommend(iphone, ALL.map((id) => id === "kbank-onesiam-signature"
  ? card(id, { unit: "THB", current: 5000, threshold: 30000, remaining: 25000, met: false, description: "x" }) : card(id)), PROMOTIONS, "best");
assert.equal(res[0].cardId, "kbank-onesiam-signature");
assert.ok(res[0].lines.some((l) => l.label.includes("waiver") && l.value === 4000));
// No installment, no installment promo.
res = recommend({ ...iphone, installment: false }, ALL.map((id) => card(id)), PROMOTIONS, "best");
assert.ok(!res[0].lines.some((l) => l.label.includes("promo")));
// M LIVE: 5% off at The Mall, points on what's paid.
res = recommend(purchase({ amount: 10000, where: ["the_mall_group"] }), ALL.map((id) => card(id)), PROMOTIONS, "best");
assert.equal(res[0].cardId, "bbl-m-live-platinum"); assert.equal(res[0].lines[0].value, 500); assert.equal(res[0].points, 1140);
// One swipe finishing a transaction-count waiver.
res = recommend(purchase({ amount: 100 }), [card("kbank-platinum", { unit: "transactions", current: 11, threshold: 12, remaining: 1, met: false, description: "x" })], PROMOTIONS, "best");
assert.ok(res[0].total >= P("kbank-platinum").annualFee.amount);

// Market comparison.
const held = (id) => ({ id, label: P(id).name, product: P(id) });
const base = { goal: "best", valuations: DEFAULT_VALUATIONS, today: "2026-12-07" };
let [m] = compareMarket({ ...base, held: [held("uob-rop-select")], candidates: [P("ttb-so-smart")], profile: { general: 10000 } });
assert.equal(m.wins.length, 0); assert.equal(m.gain, 0);
[m] = compareMarket({ ...base, held: [], candidates: [P("ttb-so-smart")], profile: { general: 10000 } });
assert.equal(m.gain, 1200); assert.equal(m.netOngoing, 1200); assert.equal(m.feeWaived, true);
[m] = compareMarket({ ...base, held: [], candidates: [P("uob-one")], profile: { online: 20000 } });
assert.equal(m.gain, 7200); assert.equal(m.feeWaived, true); // monthly cap ×12
[m] = compareMarket({ ...base, held: [], candidates: [P("thai-amex-platinum")], profile: { thai_airways: 5000 } });
near(m.gain, 1920, 0.01); near(m.netOngoing, 1920 - 5350, 0.01);
[m] = compareMarket({ ...base, held: [held("uob-rop-select")], candidates: [P("thai-amex-platinum")], profile: { thai_airways: 3000 } });
near(m.wins[0].heldValue, 720, 0.01); near(m.gain, 432, 0.01); // per-slip bonus left out
[m] = compareMarket({ ...base, held: [], candidates: [P("ttb-so-smart")], profile: {}, monthlyIncome: 12000 });
assert.equal(m.eligible, false);

// Preferences: garbage falls back to defaults; unknown buckets are refused.
assert.deepEqual(readCardPrefs("nonsense"), readCardPrefs({}));
assert.equal(readCardPrefs({ goal: "rop" }).goal, "rop");
assert.deepEqual(readCardPrefs({ categoryBuckets: { 1: "moon" } }), readCardPrefs({}));

// Spend profile: last 3 recorded months before this one, mapped categories, off-card left out, extras added.
const rows = [
  { categoryId: 1, month: "2026-08", amount: 9000 }, { categoryId: 1, month: "2026-09", amount: 3000 },
  { categoryId: 1, month: "2026-10", amount: 3000 }, { categoryId: 1, month: "2026-11", amount: 6000 },
  { categoryId: 2, month: "2026-11", amount: 1500 }, { categoryId: 3, month: "2026-11", amount: 20000 },
  { categoryId: 1, month: "2026-12", amount: 99999 },
];
const months = averageMonths(rows, "2026-12");
assert.deepEqual(months, ["2026-09", "2026-10", "2026-11"]);
const prefs = readCardPrefs({ categoryBuckets: { 1: "dining", 3: "none" }, extraSpend: { thai_airways: 4000 } });
const { profile, averages } = spendProfile([{ id: 1 }, { id: 2 }, { id: 3 }], rows, months, prefs);
assert.deepEqual(profile, { dining: 4000, general: 500, thai_airways: 4000 });
assert.equal(averages.get(3), 20000 / 3);

console.log("cards ok");

// AI privacy: lib/card-ai.ts may only reach the SDK, zod and the static catalog lists, and its request carries the
// typed sentence alone. Any import of user data, or a user id / metadata in the request, fails here.
{
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../lib/card-ai.ts", import.meta.url), "utf8");
  const imports = [...src.matchAll(/^import\s.*?from\s+"([^"]+)"|^import\s+"([^"]+)"/gm)].map((m) => m[1] ?? m[2]);
  const allowed = ["server-only", "node:fs", "@anthropic-ai/sdk", "@anthropic-ai/sdk/helpers/zod", "zod", "./card-catalog/schema.ts"];
  for (const i of imports) assert.ok(allowed.includes(i), `lib/card-ai.ts must not import ${i}`);
  assert.match(src, /messages: \[\{ role: "user", content: input \}\]/);
  assert.doesNotMatch(src, /metadata|user_id/);
  assert.equal(readCardPrefs({}).aiPerDay, 50);
  assert.equal(readCardPrefs({ aiPerDay: -1 }).aiPerDay, 50); // a bad stored value falls back to defaults
}
console.log("card AI privacy guard ok");
