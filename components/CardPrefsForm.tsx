"use client";

import { useActionState } from "react";
import { saveCardPrefs } from "@/app/actions/cards";
import NumberInput from "./NumberInput";
import Saved from "./Saved";
import type { FormState } from "@/app/actions/auth";

type Option = { key: string; label: string };

/**
 * What the market comparison works from: which kind of card spend each everyday category is, monthly spend that isn't
 * an everyday category, the goal, and what reward points are worth.
 */
export default function CardPrefsForm({ categories, buckets, extras, goals, goal, valuations, aiPerDay }: {
  categories: { id: number; name: string; average: string; bucket: string }[];
  buckets: Option[];
  extras: { key: string; label: string; amount: number }[];
  goals: Option[];
  goal: string;
  valuations: { key: string; label: string; hint: string; value: number }[];
  aiPerDay: number;
}) {
  const [state, action, pending] = useActionState<FormState | { ok: true }, FormData>(async (prev, form) => {
    const result = await saveCardPrefs(undefined, form);
    return result ?? { ok: true };
  }, undefined);
  return (
    <form id="settings" action={action} className="card space-y-5 p-5 sm:p-6">
      <div>
        <h2 className="text-lg">Your spend</h2>
        <p className="text-xs text-ink-3">Each everyday category&apos;s monthly average, as the kind of spend a card rewards. Pick &ldquo;Not on a card&rdquo; for rent by transfer or cash.</p>
      </div>

      {categories.length > 0 ? (
        <div className="divide-y divide-line">
          {categories.map((c) => (
            <label key={c.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 py-2 sm:grid-cols-[1fr_7rem_16rem]">
              <span className="text-sm font-semibold">{c.name}</span>
              <span className="num text-right text-sm text-ink-3">{c.average}</span>
              <select name={`cat_${c.id}`} defaultValue={c.bucket} aria-label={`${c.name}: kind of spend`} className="field col-span-2 sm:col-span-1">
                {buckets.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
              </select>
            </label>
          ))}
        </div>
      ) : (
        <p className="text-sm text-ink-3">No everyday spending recorded yet. Use the amounts below instead.</p>
      )}

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-bold">Not in an everyday category (฿ a month)</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {extras.map((x) => (
            <label key={x.key} className="block space-y-1.5">
              <span className="eyebrow">{x.label}</span>
              <NumberInput name={`extra_${x.key}`} placeholder="0" defaultValue={x.amount ? String(x.amount) : ""} className="field" />
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-1 text-sm font-bold">Valuing rewards</legend>
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="eyebrow">Goal</span>
          <select name="goal" defaultValue={goal} className="field">
            {goals.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
          </select>
        </label>
        {valuations.map((v) => (
          <label key={v.key} className="block space-y-1.5">
            <span className="eyebrow">{v.label} (฿)</span>
            <input name={`value_${v.key}`} type="number" min={0} max={10} step="0.01" defaultValue={v.value} className="field num" />
            <p className="text-xs text-ink-3">{v.hint}</p>
          </label>
        ))}
      </fieldset>

      <label className="block max-w-xs space-y-1.5">
        <span className="eyebrow">AI reads a day</span>
        <input name="aiPerDay" type="number" min={0} max={500} step={1} defaultValue={aiPerDay} className="field num" />
        <p className="text-xs text-ink-3">For &ldquo;Describe the purchase&rdquo; on Which card to use?. 0 turns it off.</p>
      </label>

      {state && "error" in state && state.error && <p role="alert" className="rounded-xl bg-miss-soft px-3 py-2 text-sm font-medium text-miss-text">{state.error}</p>}
      {state && "ok" in state && <Saved />}
      <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save and compare"}</button>
    </form>
  );
}
