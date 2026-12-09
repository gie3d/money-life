// node --experimental-strip-types scripts/test-guidance.mjs
import assert from "node:assert/strict";
import { looksLikeLoan } from "../lib/guidance.ts";

for (const t of ["Car loan", "Home Loans", "Mortgage", "Monthly installment", "Instalment 3", "KTC repayment", "hire-purchase",
  "ผ่อนรถ", "ค่างวดบ้าน", "สินเชื่อบ้าน", "เงินกู้", "เช่าซื้อรถ", "Leasing"]) assert.ok(looksLikeLoan(t), t);
for (const t of ["Home internet", "Netflix", "Car insurance", "Down payment", "Flights", "Sloane rent", "Utilities", "ค่าไฟ"]) assert.ok(!looksLikeLoan(t), t);
assert.ok(looksLikeLoan("Monthly", "Loans"));
assert.ok(!looksLikeLoan(null, undefined, ""));
console.log("guidance ok");
