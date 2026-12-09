// node --experimental-strip-types scripts/test-bill-save.mjs
// Bills saved toward: the pot each one has, and spending counted in the month it's paid.
import assert from "node:assert/strict";
import { dueIn, savePots } from "../lib/bills.ts";
import { savedIn } from "../lib/savings.ts";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} !~ ${b}`);
const bill = (id, over) => ({ id, name: `b${id}`, amount: 100_000, everyMonths: 12, firstDue: "2026-06-01", endDate: null, group: "Insurance", accountId: 7, note: null, planAmount: null, planDrop: false, saveUp: true, ...over });
const T = "2026-12-09";

assert.deepEqual(dueIn(bill(1), "2027-06"), ["2027-06-01"]);
assert.deepEqual(dueIn(bill(1), "2027-05"), []);
assert.deepEqual(dueIn(bill(1, { everyMonths: 1, firstDue: "2026-01-31" }), "2027-02"), ["2027-02-28"]);
assert.deepEqual(dueIn(bill(1, { endDate: "2027-01-01" }), "2027-06"), []);

// Insurance, 100k every June, started saving late: 6 months left (Dec–May), 30k already there.
let [p] = savePots([bill(1)], () => 30_000, T);
assert.equal(p.due, "2027-06-01");
assert.equal(p.monthsLeft, 6);
near(p.perMonth, 100_000 / 12);
near(p.pace, 50_000);               // half the year gone since last June
near(p.covered, 30_000);
near(p.short, 70_000);
near(p.toBeReady, 70_000 / 6);
assert.equal(p.status, "behind");
[p] = savePots([bill(1)], () => 60_000, T);
assert.equal(p.status, "on-track");
[p] = savePots([bill(1)], () => 150_000, T);
assert.equal(p.status, "ready");
near(p.short, 0);

// Two bills in one asset: what's there goes to the one due first.
const two = savePots([bill(1), bill(2, { amount: 20_000, firstDue: "2026-03-01" })], () => 50_000, T);
assert.deepEqual(two.map((x) => [x.bill.id, x.covered]), [[2, 20_000], [1, 30_000]]);
// Not saved toward, or nowhere to save: left out. A debt's negative value counts as nothing held.
assert.equal(savePots([bill(1, { saveUp: false }), bill(2, { accountId: null })], () => 1, T).length, 0);
near(savePots([bill(1)], () => -5_000, T)[0].covered, 0);

// Spending: a bill saved toward counts in full when paid; an ordinary yearly bill a twelfth each month.
const income = [{ month: "2027-05", amount: 50_000 }, { month: "2027-06", amount: 50_000 }];
near(savedIn("2027-05", income, [], [], [bill(1)]).bills, 0);
near(savedIn("2027-06", income, [], [], [bill(1)]).bills, 100_000);
near(savedIn("2027-05", income, [], [], [bill(1, { saveUp: false })]).bills, 100_000 / 12);
console.log("bill save ok");
