"use client";

import { useActionState, useState, type ReactNode } from "react";
import { addEntry } from "@/app/actions/money";
import DatePicker from "./DatePicker";
import NumberInput from "./NumberInput";
import Saved from "./Saved";
import { money } from "@/lib/format";
import type { FormState } from "@/app/actions/auth";

type Mode = "balance" | "deposit" | "withdraw";
const MODES: { id: Mode; label: string }[] = [
  { id: "balance", label: "Balance" },
  { id: "deposit", label: "Deposit" },
  { id: "withdraw", label: "Withdraw" },
];
// For a debt the same three, in its own words: what is owed, a payment (money put in) and borrowing more.
const DEBT_MODES: { id: Mode; label: string }[] = [
  { id: "balance", label: "Owed now" },
  { id: "deposit", label: "Paid off" },
  { id: "withdraw", label: "Borrowed" },
];

/**
 * Records a balance: the new total, or an amount put in or taken out, which is added to or taken from the balance
 * as of that date. `entries` are the balances already recorded, to preview the new total.
 */
export default function EntryForm({ accountId, currency, entries, initialMode = "balance", title = "Record a balance", after, debt = false }: {
  accountId: number;
  /** A debt: entries hold what is owed as a negative value, and the form asks for (and shows) the amount owed. */
  debt?: boolean;
  currency: string;
  entries: { date: string; value: number }[];
  initialMode?: "balance" | "deposit" | "withdraw";
  title?: string;
  /** Shown with the "Saved" note, such as links on to what comes next. */
  after?: ReactNode;
}) {
  // The fields hold their own state, so a saved balance is cleared by starting them afresh.
  const [fresh, setFresh] = useState(0);
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const result = await addEntry(accountId, prev, form);
    if (!result?.error) setFresh((n) => n + 1);
    return result;
  }, undefined);

  return (
    <form action={action} className="card space-y-4 p-5 sm:p-6">
      <h2 className="text-lg">{title}</h2>
      {fresh > 0 && !pending && !state?.error && <Saved key={fresh}>{after}</Saved>}
      <Fields key={fresh} currency={currency} entries={entries} initialMode={initialMode} debt={debt} />
      {state?.error && <p role="alert" className="rounded-xl bg-miss-soft px-3 py-2 text-sm font-medium text-miss-text">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
    </form>
  );
}

function Fields({ currency, entries, initialMode, debt }: { currency: string; entries: { date: string; value: number }[]; initialMode: Mode; debt: boolean }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [date, setDate] = useState("");
  const [amount, setAmount] = useState("");

  // For a debt everything here is the amount owed, a positive number; it is stored negative.
  const stored = [...entries].filter((e) => e.date <= date).sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.value ?? 0;
  const before = debt ? -stored : stored;
  const later = entries.filter((e) => e.date > date).length;
  const typed = amount.trim() === "" ? NaN : Number(amount);
  // Paying off a debt lowers what is owed; for a balance a deposit raises it.
  const up = debt ? mode === "withdraw" : mode === "deposit";
  const after = mode === "balance" ? typed : up ? before + typed : before - typed;
  const modes = debt ? DEBT_MODES : MODES;
  const amountLabel = debt
    ? (mode === "balance" ? "Owed now" : mode === "deposit" ? "Amount paid off" : "Amount borrowed")
    : (mode === "balance" ? "New balance" : mode === "deposit" ? "Amount put in" : "Amount taken out");

  return (
    <>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">{debt ? "Set what you owe, or record a payment or more borrowing" : "Set the balance, or add or take out an amount"}</legend>
        {modes.map((m) => (
          <label key={m.id} className="cursor-pointer">
            <input type="radio" name="mode" value={m.id} checked={mode === m.id} onChange={() => setMode(m.id)} className="peer sr-only" />
            <span className="inline-block rounded-full bg-surface-2 px-5 py-2 text-sm font-semibold text-ink-3 peer-checked:bg-ink peer-checked:text-surface peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky">
              {m.label}
            </span>
          </label>
        ))}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="block space-y-1.5">
          <span className="eyebrow">Date</span>
          <DatePicker name="date" label="Date" onChange={setDate} />
        </div>
        <label className="block space-y-1.5">
          <span className="eyebrow">{amountLabel} ({currency})</span>
          <NumberInput name="value" required placeholder="0" value={amount} onValueChange={setAmount} className="field" />
        </label>
      </div>
      <div className="space-y-1 rounded-xl bg-surface-2 px-4 py-3 text-sm">
        <p className="text-ink-3">
          {debt ? "Owed before" : "Balance before"}: <span className="num font-semibold text-ink">{money(before, currency)}</span>
          {Number.isFinite(after) && (
            <>
              {"  →  "}{debt ? "Owed after" : "New total"}: <span className={`num font-bold ${after < 0 ? "text-miss-text" : "text-ink"}`}>{money(after, currency)}</span>
              {mode !== "balance" && <span className="text-ink-3"> ({up ? "+" : "−"}{money(typed, currency)})</span>}
            </>
          )}
        </p>
        {after < 0 && <p className="font-semibold text-miss-text">{debt ? "That is more than you owed on this date." : "That is more than the balance on this date."}</p>}
        {later > 0 && date && (
          <p className="text-xs text-ink-3">{later} {later === 1 ? "balance is" : "balances are"} recorded after this date and will stay as recorded.</p>
        )}
      </div>
      <p className="-mt-1 text-xs text-ink-3">
        {debt
          ? <>Use Paid off and Borrowed for money you pay in or draw out, so a payment counts as saving. Use Owed now for interest and fees, or to correct the total.</>
          : <>Use Deposit and Withdraw for money you move in or out, so it isn&apos;t counted as a gain or a loss. Use Balance for interest, or to correct the total.</>}
      </p>
      <label className="block space-y-1.5">
        <span className="eyebrow">Note (optional)</span>
        <input name="note" className="field" />
      </label>
    </>
  );
}
