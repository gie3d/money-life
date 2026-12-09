// node --experimental-strip-types scripts/test-flow.mjs
// Where a month's money went: income less spending, against what the assets took in.
import assert from "node:assert/strict";
import { assetFlow, monthFlows } from "../lib/flow.ts";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} !~ ${b}`);
const e = (date, value, contribution = 0) => ({ id: 0, accountId: 0, date, value, contribution, note: null });
const asset = (id, categoryId, entries, { investment = false, firstIsFlow = false } = {}) => ({ id, categoryId, investment, firstIsFlow, entries });

// A balance counts its whole change over the month, from the last record before it.
const cash = asset(1, 10, [e("2026-09-15", 50_000), e("2026-10-10", 60_000), e("2026-10-28", 58_000)]);
near(assetFlow(cash, "2026-09-30", "2026-10-31"), 8_000);
// No record inside the month: nothing known to have changed.
near(assetFlow(cash, "2026-10-31", "2026-11-30"), 0);
// Its first record is what it already held, not money saved; changes after it in the same month are.
near(assetFlow(cash, "2026-08-31", "2026-09-30"), 0);
const opened = asset(2, 10, [e("2026-10-05", 20_000), e("2026-10-25", 23_000)]);
near(assetFlow(opened, "2026-09-30", "2026-10-31"), 3_000);

// An investment counts the money that went in or out, never the market move.
const fund = asset(3, 20, [e("2026-09-01", 10_000, 10_000), e("2026-10-05", 15_500, 5_000), e("2026-10-20", 14_000, 0)], { investment: true, firstIsFlow: true });
near(assetFlow(fund, "2026-09-30", "2026-10-31"), 5_000);
// A first purchase is money put in; holdings entered as a total are not.
near(assetFlow(fund, "2026-08-31", "2026-09-30"), 10_000);
near(assetFlow({ ...fund, firstIsFlow: false }, "2026-08-31", "2026-09-30"), 0);

// A debt (negative) paid down by 4,000 and charged 500 interest: 3,500 of saving.
const loan = asset(4, 30, [e("2026-09-30", -100_000), e("2026-10-25", -96_500, 4_000)]);
near(assetFlow(loan, "2026-09-30", "2026-10-31"), 3_500);

// The month: 80,000 in, 25,000 everyday, a 2,000 hobby, a 1,200 yearly bill (100 a month).
const bills = [{ id: 1, name: "b", amount: 1_200, everyMonths: 12, firstDue: "2026-01-01", endDate: null, group: "Home", accountId: null, note: null, planAmount: null, planDrop: false }];
const flows = monthFlows("2026-10", "2026-11-12", [cash, fund, loan],
  [{ month: "2026-10", amount: 80_000 }], [{ categoryId: 1, month: "2026-10", amount: 25_000 }, { categoryId: 1, month: "2026-11", amount: 4_000 }],
  [{ date: "2026-10-03", amount: 2_000 }], bills);
const oct = flows[0];
assert.equal(flows.length, 2);
near(oct.income, 80_000);
near(oct.spent, 27_100);
near(oct.left, 52_900);
near(oct.saved, 8_000 + 5_000 + 3_500);
near(oct.unaccounted, 52_900 - 16_500);
assert.deepEqual(oct.byCategory.map((c) => c.categoryId), [10, 20, 30]);
assert.equal(oct.balances, 2);
assert.equal(oct.updated, 2);
assert.equal(oct.partial, false);
// November: no income yet, so nothing to compare; still going.
const nov = flows[1];
assert.equal(nov.income, null);
assert.equal(nov.unaccounted, null);
near(nov.spent, 4_100);
assert.equal(nov.updated, 0);
assert.equal(nov.partial, true);
console.log("flow ok");

// Net worth over the month: end = start + saved + market + added.
import { assetMonth } from "../lib/flow.ts";
const m = assetMonth(fund, "2026-09-30", "2026-10-31");
near(m.start, 10_000);
near(m.end, 14_000);
near(m.flow, 5_000);
near(m.market, -1_000);
near(m.added, 0);
// A balance first recorded this month: what it held is added, its later change saved, no market.
const o = assetMonth(opened, "2026-09-30", "2026-10-31");
near(o.added, 20_000);
near(o.flow, 3_000);
near(o.market, 0);
// Holdings entered as a total: added, and the move after it is market.
const held = assetMonth({ ...fund, firstIsFlow: false }, "2026-08-31", "2026-09-30");
near(held.added, 10_000);
near(held.flow, 0);
near(held.market, 0);
for (const x of flows) near(x.end, x.start + x.saved + x.market + x.added);
near(oct.start, 50_000 + 10_000 - 100_000);
// Only investments move with the market; a debt's interest is part of its balance change (saved).
near(oct.market, -1_000);
console.log("net worth bridge ok");
