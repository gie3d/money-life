import Link from "next/link";
import { ADD_DEBT_HREF } from "@/lib/guidance";

type Place = "plan" | "bill" | "debt";

const ROWS: { id: Place; when: string; examples: string; use: string; href: string }[] = [
  { id: "plan", when: "Something you'll pay for later", examples: "a trip, a car's down payment, school fees", use: "Plan – Spending", href: "/plans" },
  { id: "bill", when: "A regular cost with no balance to pay off", examples: "internet, insurance, a subscription", use: "Bills", href: "/bills" },
  { id: "debt", when: "Money you've already borrowed and owe now", examples: "a home loan, a car loan, a card balance", use: "A debt, on Assets", href: ADD_DEBT_HREF },
];

/**
 * "Plan, bill or debt?": which of the three something belongs in, folded away under one line on each of their pages.
 * `here` is the page it's on, marked in the table.
 */
export default function WhereItGoes({ here, open = false }: { here: Place; open?: boolean }) {
  return (
    <details open={open} className="card group p-4 text-sm sm:px-6">
      <summary className="cursor-pointer list-none font-semibold text-ink-2">
        <span className="mr-1.5 inline-block transition-transform group-open:rotate-90" aria-hidden>›</span>
        Plan, bill or debt? Where something belongs
      </summary>
      <ul className="mt-3 divide-y divide-line">
        {ROWS.map((r) => (
          <li key={r.id} className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 ${r.id === here ? "font-semibold" : ""}`}>
            <span className="min-w-0">
              <span className="block">{r.when}</span>
              <span className="block text-xs font-normal text-ink-3">{r.examples}</span>
            </span>
            {r.id === here
              ? <span className="shrink-0 rounded-full bg-surface-2 px-3 py-1 text-xs">{r.use} · this page</span>
              : <Link href={r.href} className="shrink-0 rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold text-brand-dk hover:bg-line">{r.use} →</Link>}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-ink-3">
        Why it matters: a plan or a bill counts as money spent, while paying down a debt only moves money from your cash to
        what you owe, so your net worth doesn&apos;t change. A big purchase often starts as a plan and, if you borrow for it,
        becomes a debt. The interest on a loan is real spending: log it under Everyday if you want Money flow to add up.
      </p>
    </details>
  );
}
