/**
 * Plan, bill or debt: three places money going out can be put, which count it differently. A spending plan is money
 * you'll spend later, a bill a regular cost with no balance to pay off, a debt money already borrowed. A loan payment
 * put in a plan or a bill counts paying it down as spending, which it isn't: cash and the debt fall together.
 */

/** Where a new debt is added: Assets, with a debt category picked. */
export const ADD_DEBT_HREF = "/accounts?add=debt#new-asset";

// Words that say "a payment on a loan", in English and Thai. Whole words in English, so "loan" doesn't catch "sloane".
const LOAN = /\b(loans?|mortgage|installments?|instalments?|repayments?|hire[- ]?purchase|leasing|car finance)\b|ผ่อน|งวด|สินเชื่อ|กู้|เช่าซื้อ|ลีสซิ่ง|จำนอง/i;

/** True when a name (or a bill's group) reads like a payment on a loan. */
export const looksLikeLoan = (...texts: (string | null | undefined)[]) => texts.some((t) => !!t && LOAN.test(t));
