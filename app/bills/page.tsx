import type { Metadata } from "next";
import Link from "next/link";
import SectionTabs from "@/components/SectionTabs";
import BillForm from "@/components/BillForm";
import BillsTable from "@/components/BillsTable";
import WhereItGoes from "@/components/WhereItGoes";
import { ADD_DEBT_HREF, looksLikeLoan } from "@/lib/guidance";
import { dueWithin, savePots } from "@/lib/bills";
import { listAccounts, listBills, listCategories, listEntries, listPrices, listTrades } from "@/lib/data";
import { holdings } from "@/lib/portfolio";
import { isDebt } from "@/lib/types";
import Info from "@/components/Info";
import { day, money } from "@/lib/format";
import { sortByCategory } from "@/lib/group";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Bills" };

export default async function BillsPage() {
  const user = await requireUser();
  const [bills, accounts, categories, entries, trades, prices] = await Promise.all([
    listBills(user.id), listAccounts(user.id), listCategories(user.id), listEntries(user.id), listTrades(user.id), listPrices(user.id),
  ]);
  const cur = user.currency;
  const today = new Date().toISOString().slice(0, 10);
  const groups = [...new Set(bills.map((b) => b.group))];
  const payFrom = sortByCategory(accounts, (a) => a.categoryId, categories)
    .map((a) => ({ id: a.id, name: a.name, categoryId: a.categoryId, category: a.categoryName, debt: isDebt(a) }));
  const soon = dueWithin(bills, today, 30);
  // Bills saved toward, against what the asset each builds up in holds today.
  const held = holdings(accounts, entries, trades, prices);
  const pots = savePots(bills, (id) => held.find((h) => h.account.id === id)?.value ?? 0, today);
  const nameOf = (id: number | null) => accounts.find((a) => a.id === id)?.name ?? "";
  // Bills already saved that read like a loan payment: the time to move them is when they're seen.
  const loanLike = bills.filter((b) => looksLikeLoan(b.name, b.group));

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      <SectionTabs section="spending" current="/bills" />
      <div>
        <h1 className="text-3xl">Bills</h1>
        <p className="mt-1 text-sm text-ink-3">
          What you pay regularly, what it adds up to each month, and what it would come to if you changed some. A loan installment isn&apos;t a bill:{" "}
          <Link href={ADD_DEBT_HREF} className="font-semibold text-brand-dk">add the loan as a debt</Link>, since paying it down isn&apos;t spending.
        </p>
      </div>

      {loanLike.length > 0 && (
        <p role="note" className="rounded-xl bg-brand-soft px-4 py-3 text-sm text-ink-2">
          <span className="font-semibold text-ink">{loanLike.map((b) => b.name).join(", ")} {loanLike.length === 1 ? "looks" : "look"} like a loan payment.</span>{" "}
          As a bill, every payment counts as spending, though paying down a loan only moves money from your cash to what you owe.{" "}
          <Link href={ADD_DEBT_HREF} className="font-semibold text-brand-dk underline">Add the loan as a debt</Link>, then delete the bill here.
        </p>
      )}

      {bills.length > 0 && (
        <>
          <BillsTable bills={bills} today={today} currency={cur} groups={groups} accounts={payFrom} />

          {pots.length > 0 && (
            <section className="card p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-lg">
                Saving toward
                <Info label="About saving toward a bill">
                  Each bill here has its cost set aside month by month in the asset it&apos;s paid from. Covered is what that asset holds today; when several bills
                  build up in the same asset, what it holds goes to the one due first. If the asset also holds other money, covered reads higher than what
                  you&apos;ve really put aside: a separate savings account keeps it clear. On track means it holds at least the monthly share since the last payment.
                </Info>
              </h2>
              <ul className="mt-2 divide-y divide-line">
                {pots.map((p) => (
                  <li key={p.bill.id} className="space-y-2 py-3 text-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <span className="font-semibold">{p.bill.name}<span className="font-normal text-ink-3"> · {money(p.bill.amount, cur)} on {day(p.due)} · in {nameOf(p.bill.accountId)}</span></span>
                      <span className={`text-xs font-semibold ${p.status === "behind" ? "text-miss-text" : "text-go-text"}`}>
                        {p.status === "ready" ? "✓ Ready" : p.status === "on-track" ? "✓ On track" : "Behind"}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={`${money(p.covered, cur)} of ${money(p.bill.amount, cur)} set aside`}>
                      <div className={`h-full rounded-full ${p.status === "behind" ? "bg-miss" : "bg-go"}`} style={{ width: `${Math.min(100, (p.covered / p.bill.amount) * 100)}%` }} />
                    </div>
                    <p className="num text-xs text-ink-3">
                      {money(p.covered, cur)} of {money(p.bill.amount, cur)} set aside
                      {p.short > 0.005 && (
                        <> · <span className={`font-semibold ${p.toBeReady > p.perMonth + 0.5 ? "text-ink" : ""}`}>put in {money(p.toBeReady, cur)} a month</span> for the next {p.monthsLeft} {p.monthsLeft === 1 ? "month" : "months"} to be ready
                        {p.toBeReady > p.perMonth + 0.5 && <> (then {money(p.perMonth, cur)} a month after)</>}</>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card p-5 sm:p-6">
            <h2 className="text-lg">Due in the next 30 days</h2>
            {soon.length === 0 ? (
              <p className="mt-2 text-sm text-ink-3">Nothing due in the next 30 days.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {soon.map(({ bill, date }) => (
                  <li key={bill.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="num w-28 shrink-0 text-ink-3">{day(date)}</span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{bill.name}<span className="font-normal text-ink-3"> · {bill.group}</span></span>
                    <span className="num font-semibold">{money(bill.amount, cur)}</span>
                  </li>
                ))}
                <li className="flex items-center gap-3 py-2.5 text-sm font-bold">
                  <span className="flex-1">Total</span>
                  <span className="num">{money(soon.reduce((s, x) => s + x.bill.amount, 0), cur)}</span>
                </li>
              </ul>
            )}
          </section>
        </>
      )}

      <BillForm currency={cur} groups={groups} accounts={payFrom} />
      <WhereItGoes here="bill" />
    </div>
  );
}
