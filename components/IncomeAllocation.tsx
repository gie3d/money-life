"use client";

import { useActionState, useState } from "react";
import { setPlanAllocations } from "@/app/actions/plans";
import NumberInput from "./NumberInput";
import Saved from "./Saved";
import { groupBy } from "@/lib/group";
import { money, plainNumber } from "@/lib/format";
import type { FormState } from "@/app/actions/auth";
import type { PlanAllocation } from "@/lib/types";

export type AllocationAsset = { id: number; name: string; color: string; categoryId: number; category: string; archived: boolean };

type Row = { key: number; target: string; mode: "amount" | "percent"; value: string };

let next = 0;
const blank = (): Row => ({ key: ++next, target: "", mode: "amount", value: "" });

/**
 * Where an income plan's money is meant to go: each row sends a fixed amount, or a share of the total, to one asset.
 * What no row takes is what's left. Only a plan: nothing is moved between assets.
 */
export default function IncomeAllocation({ planId, total, payments, assets, allocations, currency }: {
  planId: number;
  /** The plan's total income: what the rows share out. */
  total: number;
  /** How many payments the income comes in, when it is one item paid several times (a salary); otherwise null. */
  payments: number | null;
  assets: AllocationAsset[];
  allocations: PlanAllocation[];
  currency: string;
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    allocations.length
      ? allocations.map((a) => ({ key: ++next, target: String(a.accountId), mode: a.mode, value: plainNumber(a.value) }))
      : [blank()],
  );
  const [saved, setSaved] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const result = await setPlanAllocations(planId, prev, form);
    setSaved(!result?.error);
    return result;
  }, undefined);

  const edit = (key: number, patch: Partial<Row>) => {
    setSaved(false);
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };
  const amountOf = (r: Row) => {
    const v = Number(r.value) || 0;
    return r.mode === "percent" ? (total * v) / 100 : v;
  };
  const byId = new Map(assets.map((a) => [String(a.id), a]));
  const planned = rows.reduce((s, r) => s + amountOf(r), 0);
  const left = total - planned;
  const segments = rows.map((r) => ({ key: r.key, value: amountOf(r), color: byId.get(r.target)?.color ?? "var(--ink-3)", name: byId.get(r.target)?.name ?? "No asset yet" })).filter((s) => s.value > 0);
  const scale = Math.max(total, planned) || 1;
  const groups = groupBy(assets, (a) => a.categoryId);
  const each = (n: number) => (payments ? ` · ${money(n / payments, currency)} each payment` : "");

  return (
    <form action={action} className="card space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="text-lg">Where it goes</h2>
        <p className="text-xs text-ink-3">
          Plan where this money should go: pick an asset and give it an amount, or a share of the total income. What isn&apos;t given a place is what&apos;s left. This is only a plan: nothing is moved.
        </p>
      </div>

      {total <= 0 ? (
        <p className="text-sm text-ink-3">Add some income above first, then plan where it goes.</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-4">
            <Figure label="Income" value={money(total, currency)} hint={payments ? `${money(total / payments, currency)} each payment` : undefined} />
            <Figure label="Planned" value={money(planned, currency)} hint={`${Math.round((planned / total) * 100)}%`} />
            <Figure label={left < 0 ? "Over by" : "Left"} value={money(Math.abs(left), currency)}
              hint={payments ? `${money(Math.abs(left) / payments, currency)} each payment` : `${Math.round((Math.abs(left) / total) * 100)}%`}
              cls={left < 0 ? "text-miss-text" : left > 0 ? "text-go-text" : ""} />
          </div>

          <div className="flex h-3 overflow-hidden rounded-full bg-surface-2" role="img"
            aria-label={`${segments.map((s) => `${s.name} ${money(s.value, currency)}`).join(", ")}${segments.length ? ", " : ""}${left >= 0 ? `left ${money(left, currency)}` : `over by ${money(-left, currency)}`}`}>
            {segments.map((s) => (
              <span key={s.key} title={`${s.name}: ${money(s.value, currency)}`} className="h-full border-r-2 border-surface last:border-r-0"
                style={{ width: `${(s.value / scale) * 100}%`, background: s.color }} />
            ))}
          </div>

          <ul className="space-y-2">
            {rows.map((r, i) => {
              const asset = byId.get(r.target);
              const amount = amountOf(r);
              return (
                <li key={r.key} className="rounded-2xl border border-line p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: asset?.color ?? "var(--line)" }} />
                    <select name="target" value={r.target} onChange={(e) => edit(r.key, { target: e.target.value })}
                      aria-label={`Asset for row ${i + 1}`} className="field min-w-0 flex-1 basis-48">
                      <option value="">Pick an asset…</option>
                      {groups.map(({ key, items }) => {
                        const shown = items.filter((a) => !a.archived || String(a.id) === r.target);
                        return shown.length > 0 && (
                          <optgroup key={key} label={items[0].category}>
                            {shown.map((a) => <option key={a.id} value={a.id}>{a.name}{a.archived ? " (archived)" : ""}</option>)}
                          </optgroup>
                        );
                      })}
                    </select>
                    <div className="flex flex-1 basis-40 items-center gap-2">
                      <NumberInput name="value" value={r.value} onValueChange={(v) => edit(r.key, { value: v })} placeholder="0"
                        aria-label={`${r.mode === "percent" ? "Share" : "Amount"} for row ${i + 1}`} className="field min-w-0 flex-1 text-right" />
                      <input type="hidden" name="mode" value={r.mode} />
                      <div role="group" aria-label={`Amount or share for row ${i + 1}`} className="inline-flex shrink-0 rounded-full bg-surface-2 p-0.5 text-xs font-semibold">
                        {(["amount", "percent"] as const).map((m) => (
                          <button key={m} type="button" aria-pressed={r.mode === m}
                            onClick={() => {
                              // Switching keeps the same money: 10,000 of 50,000 becomes 20%.
                              if (m === r.mode) return;
                              const v = Number(r.value);
                              const conv = !v ? r.value : m === "percent" ? String(Math.round((v / total) * 10000) / 100) : String(Math.round(total * v) / 100);
                              edit(r.key, { mode: m, value: conv });
                            }}
                            className={`rounded-full px-2.5 py-1 ${r.mode === m ? "bg-surface text-ink shadow-sm" : "text-ink-3 hover:text-ink"}`}>
                            {m === "percent" ? "%" : currency}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button type="button" aria-label={`Remove row ${i + 1}`}
                      onClick={() => { setSaved(false); setRows((rs) => rs.filter((x) => x.key !== r.key)); }}
                      className="grid size-8 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-surface-2">×</button>
                  </div>
                  {amount > 0 && (
                    <p className="num mt-1.5 pl-4 text-xs text-ink-3">
                      {r.mode === "percent" ? money(amount, currency) : `${Math.round((amount / total) * 1000) / 10}% of the income`}
                      {each(amount)}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <button type="button" onClick={() => { setSaved(false); setRows((rs) => [...rs, blank()]); }} className="btn btn-quiet">+ Add a target</button>
        </>
      )}

      {state?.error && <p role="alert" className="rounded-xl bg-miss-soft px-3 py-2 text-sm font-medium text-miss-text">{state.error}</p>}
      {total > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save plan"}</button>
          {saved && !pending && <Saved />}
        </div>
      )}
    </form>
  );
}

function Figure({ label, value, hint, cls = "" }: { label: string; value: string; hint?: string; cls?: string }) {
  return (
    <div>
      <p className="eyebrow">{label}</p>
      <p className={`num text-lg font-bold ${cls}`}>{value}</p>
      {hint && <p className={`num text-xs ${cls || "text-ink-3"}`}>{hint}</p>}
    </div>
  );
}
