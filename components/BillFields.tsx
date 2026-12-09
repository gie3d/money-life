"use client";

import { useState } from "react";
import DatePicker from "./DatePicker";
import LoanHint from "./LoanHint";
import NumberInput from "./NumberInput";
import { BILL_GROUPS, EVERY } from "@/lib/bills";
import { plainNumber } from "@/lib/format";
import { looksLikeLoan } from "@/lib/guidance";
import { groupBy } from "@/lib/group";
import type { Bill } from "@/lib/types";

export type PayFrom = { id: number; name: string; categoryId: number; category: string; debt?: boolean };

/** The inputs of a bill, blank for a new one or filled from `bill` when editing. */
export default function BillFields({ currency, bill, groups, accounts }: { currency: string; bill?: Bill; groups: string[]; accounts: PayFrom[] }) {
  const [ends, setEnds] = useState(bill?.endDate != null);
  const suggestions = [...new Set([...groups, ...BILL_GROUPS])];
  const [name, setName] = useState(bill?.name ?? "");
  const [group, setGroup] = useState(bill?.group ?? "");
  const [every, setEvery] = useState(String(bill?.everyMonths ?? 1));
  const [amount, setAmount] = useState(bill ? plainNumber(bill.amount) : "");
  const [saveUp, setSaveUp] = useState(bill?.saveUp ?? false);
  const [account, setAccount] = useState(bill?.accountId != null ? String(bill.accountId) : "");
  const months = Number(every);
  const perMonth = Number(amount.replace(/,/g, "")) / months;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block space-y-1.5">
        <span className="eyebrow">Name</span>
        <input name="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Home internet" className="field" />
      </label>
      <label className="block space-y-1.5">
        <span className="eyebrow">Group</span>
        <input name="group" list="bill-groups" value={group} onChange={(e) => setGroup(e.target.value)} placeholder="e.g. Utilities" className="field" />
        <datalist id="bill-groups">{suggestions.map((g) => <option key={g} value={g} />)}</datalist>
      </label>
      {looksLikeLoan(name, group) && <LoanHint className="sm:col-span-2" />}
      <label className="block space-y-1.5">
        <span className="eyebrow">Amount each time ({currency})</span>
        <NumberInput name="amount" required placeholder="0" value={amount} onValueChange={setAmount} className="field" />
      </label>
      <label className="block space-y-1.5">
        <span className="eyebrow">How often</span>
        <select name="every" value={every} onChange={(e) => setEvery(e.target.value)} className="field">
          {EVERY.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
        </select>
      </label>
      <div className="block space-y-1.5">
        <span className="eyebrow">A payment date</span>
        <DatePicker name="first_due" label="A payment date" defaultValue={bill?.firstDue} />
        <p className="text-xs text-ink-3">Any date it was or will be paid; the others follow from it.</p>
      </div>
      <div className="block space-y-1.5">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={ends} onChange={(e) => setEnds(e.target.checked)} className="size-4 accent-[var(--brand)]" />
          <span className="eyebrow">Ends on a date</span>
        </label>
        {ends ? <DatePicker name="end_date" label="End date" defaultValue={bill?.endDate ?? undefined} /> : <p className="text-xs text-ink-3">Keeps going until you change it, like rent or a subscription.</p>}
      </div>
      <label className="block space-y-1.5">
        <span className="eyebrow">Paid from (optional)</span>
        <select name="account" value={account} onChange={(e) => setAccount(e.target.value)} className="field">
          <option value="">Not set</option>
          {groupBy(saveUp && months > 1 ? accounts.filter((a) => !a.debt) : accounts, (a) => a.categoryId).map(({ key, items }) => (
            <optgroup key={key} label={items[0].category}>
              {items.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      {months > 1 && (
        <div className="space-y-1.5 rounded-xl bg-surface-2 px-3 py-2.5 sm:col-span-2">
          <label className="flex items-start gap-2">
            <input type="checkbox" name="save_up" checked={saveUp} onChange={(e) => setSaveUp(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--brand)]" />
            <span className="text-sm">
              <span className="font-semibold">Save toward it each month</span>
              {Number.isFinite(perMonth) && perMonth > 0 && <span className="num text-ink-3"> · about {plainNumber(Math.ceil(perMonth))} {currency} a month</span>}
              <span className="block text-xs text-ink-3">
                Set its cost aside month by month in the asset under Paid from (a separate savings account works best). The Bills page shows whether
                it&apos;s on track, and it counts as spending in the month you pay it.
              </span>
            </span>
          </label>
          {saveUp && account === "" && <p className="text-xs font-semibold text-miss-text">Pick the asset the money builds up in under Paid from.</p>}
        </div>
      )}
      <label className="block space-y-1.5">
        <span className="eyebrow">Note (optional)</span>
        <input name="note" defaultValue={bill?.note ?? undefined} placeholder="e.g. contract no., promo until March" className="field" />
      </label>
    </div>
  );
}
