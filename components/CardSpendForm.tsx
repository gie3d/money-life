"use client";

import { useActionState, useState } from "react";
import { addCardSpend } from "@/app/actions/cards";
import DatePicker from "./DatePicker";
import NumberInput from "./NumberInput";
import type { FormState } from "@/app/actions/auth";

/** Logs spend on one card toward its fee waiver. One entry can stand for many purchases. */
export default function CardSpendForm({ cardId, today, groups }: { cardId: number; today: string; groups: { value: string; label: string }[] }) {
  // The fields hold their own state, so a saved entry is cleared by starting them afresh.
  const [fresh, setFresh] = useState(0);
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const result = await addCardSpend(cardId, prev, form);
    if (!result?.error) setFresh((n) => n + 1);
    return result;
  }, undefined);
  return (
    <form key={fresh} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="eyebrow">Amount (฿)</span>
          <NumberInput name="amount" required placeholder="0" className="field" />
        </label>
        <div className="block space-y-1.5">
          <span className="eyebrow">Date</span>
          <DatePicker name="spent_on" label="Date" defaultValue={today} />
        </div>
        <label className="block space-y-1.5">
          <span className="eyebrow">Purchases</span>
          <input name="transactions" type="number" min={1} max={10000} placeholder="1" className="field num" />
          <p className="text-xs text-ink-3">For a &ldquo;total so far&rdquo;, how many purchases it covers.</p>
        </label>
        <label className="block space-y-1.5">
          <span className="eyebrow">Where (optional)</span>
          <select name="merchant_group" defaultValue="" className="field">
            <option value="">Anywhere</option>
            {groups.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </select>
        </label>
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="eyebrow">Note (optional)</span>
          <input name="note" maxLength={200} placeholder="e.g. Total from the November statement" className="field" />
        </label>
      </div>
      {state?.error && <p role="alert" className="rounded-xl bg-miss-soft px-3 py-2 text-sm font-medium text-miss-text">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "Adding…" : "Add"}</button>
    </form>
  );
}
