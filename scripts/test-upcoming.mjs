// node --experimental-strip-types scripts/test-upcoming.mjs
// Home's "Next 30 days": bills, card payments and fees, and plan costs, soonest first.
import assert from "node:assert/strict";
import { dueSoon } from "../lib/upcoming.ts";

const T = "2026-12-09";
const bill = (id, name, amount, firstDue, every = 1, endDate = null) => ({ id, name, amount, everyMonths: every, firstDue, endDate, group: "Home", accountId: null, note: null, planAmount: null, planDrop: false });
const card = (id, over) => ({
  id, bank: "KBank", name: "Visa", last4: "1234", statementDay: 28, dueDay: 15, lastPaid: null, creditLimit: null, feeAmount: null,
  feeDate: null, feeWaiver: null, autopay: "manual", accountId: null, expires: null, status: "active", note: null, productId: null,
  pointsBalance: null, debtAccountId: null, ...over,
});
const item = (id, planId, name, amount, startDate, over = {}) => ({ id, planId, kind: "cost", name, amount, frequency: "once", startDate, occurrences: 1, done: false, ...over });

const due = dueSoon({
  today: T,
  bills: [bill(1, "Internet", 599, "2026-01-20"), bill(2, "Insurance", 12_000, "2026-03-01", 12), bill(3, "Old gym", 900, "2026-01-10", 1, "2026-06-10")],
  cards: [
    card(1, { debtAccountId: 50 }),                                           // due 15 Dec, owed 12,400
    card(2, { name: "Gold", lastPaid: "2026-12-05" }),                         // paid already
    card(3, { name: "Platinum", feeAmount: 4_000, feeDate: "2025-12-20", feeWaiver: "Spend 40k" }), // due 15 Dec, unknown amount; fee 20 Dec
    card(4, { status: "closed", feeAmount: 1_000, feeDate: "2025-12-20" }),     // closed: nothing
  ],
  owedOn: (id) => (id === 50 ? 12_400 : undefined),
  planItems: [
    item(1, 7, "Flights", 30_000, "2026-12-28"),
    item(2, 7, "Hotel", 20_000, "2027-02-01"),               // too far
    item(3, 7, "Deposit", 5_000, "2026-12-12", { done: true }), // ticked off
    item(4, 8, "Salary", 80_000, "2026-12-25", { kind: "income" }), // income isn't a payment
    item(5, 9, "Tuition", 10_000, "2026-10-01", { frequency: "monthly", occurrences: 6 }), // monthly: 1 Jan is in
  ],
  planName: (id) => `Plan ${id}`,
});

assert.deepEqual(due.map((d) => `${d.date} ${d.kind} ${d.name} ${d.amount}`), [
  "2026-12-15 card KBank · Platinum ··1234 null",
  "2026-12-15 card KBank · Visa ··1234 12400",
  "2026-12-20 bill Internet 599",
  "2026-12-20 fee KBank · Platinum ··1234 4000",
  "2026-12-28 plan Flights 30000",
  "2027-01-01 plan Tuition 10000",
]);
assert.equal(due.find((d) => d.kind === "fee").detail, "Yearly fee · may be waived");
assert.equal(due.find((d) => d.kind === "plan").detail, "Plan 7");
console.log("upcoming ok");
