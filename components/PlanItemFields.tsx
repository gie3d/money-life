"use client";

import Link from "next/link";
import { useState } from "react";
import DatePicker from "./DatePicker";
import LoanHint from "./LoanHint";
import NumberInput from "./NumberInput";
import { plainNumber } from "@/lib/format";
import { looksLikeLoan } from "@/lib/guidance";
import { FREQUENCIES, type Frequency, type PlanItem, type PlanItemKind } from "@/lib/types";

/** The inputs of one cost or income, blank for a new one or filled from `item` when editing. */
export default function PlanItemFields({ currency, item, kind = item?.kind ?? "cost" }: { currency: string; item?: PlanItem; kind?: PlanItemKind }) {
  const income = kind === "income";
  const [frequency, setFrequency] = useState<Frequency>(item?.frequency ?? "once");
  const repeats = frequency !== "once";
  const [name, setName] = useState(item?.name ?? "");

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="kind" value={kind} />
      <label className="block space-y-1.5 sm:col-span-2">
        <span className="eyebrow">What it is</span>
        <input name="name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder={income ? "e.g. Salary, Bonus" : "e.g. Down payment"} className="field" />
      </label>
      {!income && looksLikeLoan(name) && <LoanHint className="sm:col-span-2" />}
      {!income && frequency === "yearly" && !looksLikeLoan(name) && (
        <p role="note" className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-ink-2 sm:col-span-2">
          <span className="font-semibold text-ink">A cost that comes back every year?</span> Like an insurance premium: add it as a{" "}
          <Link href="/bills" className="font-semibold text-brand-dk">bill with Save toward it</Link>, which sets its cost aside month by month and shows
          if you&apos;re on track. Keep it here if it belongs to this plan only.
        </p>
      )}
      <label className="block space-y-1.5">
        <span className="eyebrow">Amount ({currency}){repeats ? " each time" : ""}</span>
        <NumberInput name="amount" required placeholder="0" defaultValue={item ? plainNumber(item.amount) : ""} className="field" />
      </label>
      <label className="block space-y-1.5">
        <span className="eyebrow">{income ? "Type" : "How often"}</span>
        <select name="frequency" value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)} className="field">
          {income && <option value="once">One-time income</option>}
          {income && <option value="monthly">Recurring, every month</option>}
          {income && <option value="yearly">Recurring, every year</option>}
          {!income && FREQUENCIES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
        </select>
      </label>
      <div className="block space-y-1.5">
        <span className="eyebrow">{repeats ? (income ? "First payday" : "First payment") : "Date"}</span>
        <DatePicker name="date" label={repeats ? "First payment" : "Date"} defaultValue={item?.startDate} />
      </div>
      {repeats ? (
        <label className="block space-y-1.5">
          <span className="eyebrow">{income ? "Number of payments to count" : "Number of payments"}</span>
          <input name="occurrences" type="number" min={1} max={600} step={1} required defaultValue={item && item.frequency !== "once" ? item.occurrences : income ? 60 : 12} className="field" />
        </label>
      ) : (
        <input type="hidden" name="occurrences" value="1" />
      )}
    </div>
  );
}
