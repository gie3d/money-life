"use client";

import { useActionState } from "react";
import { describePurchase, type DescribeState } from "@/app/actions/card-ai";

/** One sentence in English or Thai; the AI fills the form below from it. */
export default function DescribePurchaseForm({ goal, maxLength }: { goal: string; maxLength: number }) {
  const [state, action, pending] = useActionState<DescribeState, FormData>(describePurchase, undefined);
  return (
    <form action={action} className="card space-y-3 p-5 sm:p-6">
      <label className="eyebrow block" htmlFor="describe">Describe the purchase</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="describe"
          name="text"
          maxLength={maxLength}
          required
          defaultValue={state?.text}
          placeholder="e.g. iPhone 29,900 at Studio7 ICONSIAM, 0% 10 months"
          className="field"
        />
        <input type="hidden" name="goal" value={goal} />
        <button className="btn shrink-0" disabled={pending}>{pending ? "Reading…" : "Read it"}</button>
      </div>
      {state?.error && <p role="alert" className="rounded-xl bg-miss-soft px-3 py-2 text-sm font-medium text-miss-text">{state.error}</p>}
      <p className="text-xs text-ink-3">Only this sentence is sent to the AI (Claude Haiku). Your cards, spending and other data never are.</p>
    </form>
  );
}
