import Link from "next/link";
import { ADD_DEBT_HREF } from "@/lib/guidance";

type Place = "plan" | "bill" | "debt";

// Which page each row sends to; two rows can share one (a bill, saved toward or not).
type Row = { id: string; page: Place; when: string; examples: string; use: string; href: string };

const ROWS: Row[] = [
  { id: "plan", page: "plan", when: "Something you'll pay for once, later", examples: "a trip, a car's down payment, a wedding", use: "Plan – Spending", href: "/plans" },
  { id: "bill", page: "bill", when: "A regular cost with no balance to pay off", examples: "internet, rent, a subscription", use: "Bills", href: "/bills" },
  { id: "save", page: "bill", when: "A big cost that comes back every year, saved for month by month", examples: "an insurance premium, a yearly tax, school fees", use: "Bills, with Save toward it", href: "/bills" },
  { id: "debt", page: "debt", when: "Money you've already borrowed and owe now", examples: "a home loan, a car loan, a card balance", use: "A debt, on Assets", href: ADD_DEBT_HREF },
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
          <li key={r.id} className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 ${r.page === here ? "font-semibold" : ""}`}>
            <span className="min-w-0">
              <span className="block">{r.when}</span>
              <span className="block text-xs font-normal text-ink-3">{r.examples}</span>
            </span>
            {r.page === here
              ? <span className="shrink-0 rounded-full bg-surface-2 px-3 py-1 text-xs">{r.use} · this page</span>
              : <Link href={r.href} className="shrink-0 rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold text-brand-dk hover:bg-line">{r.use} →</Link>}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-ink-3">
        Why it matters: a plan or a bill counts as money spent, while paying down a debt only moves money from your cash to
        what you owe, so your net worth doesn&apos;t change. A big purchase often starts as a plan and, if you borrow for it,
        becomes a debt. The interest on a loan is real spending: log it under Everyday if you want Money flow to add up.
        A bill you save toward counts as spending in the month you pay it; until then the money set aside is still yours.
      </p>
    </details>
  );
}
