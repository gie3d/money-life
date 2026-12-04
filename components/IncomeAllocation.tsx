"use client";

import { useActionState, useState } from "react";
import { setPlanAllocations } from "@/app/actions/plans";
import NumberInput from "./NumberInput";
import Saved from "./Saved";
import { ON_TARGET } from "@/lib/allocation";
import { groupBy } from "@/lib/group";
import { money, plainNumber } from "@/lib/format";
import type { FormState } from "@/app/actions/auth";
import type { PlanAllocation } from "@/lib/types";

/** An asset to send money to; `value` is what it is worth now (0 when archived: it is out of the mix). */
export type AllocationAsset = { id: number; name: string; color: string; categoryId: number; category: string; archived: boolean; value: number };
/** A category, with the share of the total aimed for on the Allocation page (0 to 1), or null. */
export type AllocationCategory = { id: number; name: string; color: string; target: number | null };

/** A spending plan a row can pay towards, with what it still has to pay from today on. */
export type AllocationPlan = { id: number; name: string; archived: boolean; toPay: number };

/** Spending plans have no category colour: one muted tone for all of them. */
const SPEND = "var(--ink-2)";

type Row = { key: number; target: string; mode: "amount" | "percent"; value: string; done: boolean };

let next = 0;
const blank = (): Row => ({ key: ++next, target: "", mode: "amount", value: "", done: false });

/**
 * Where an income plan's money is meant to go: each row sends a fixed amount, or a share of the total, to one asset.
 * What no row takes is what's left. Only a plan: nothing is moved between assets.
 */
export default function IncomeAllocation({ planId, total, payments, assets, categories, plans, allocations, defaultAccountId, currency }: {
  planId: number;
  /** The plan's total income: what the rows share out. */
  total: number;
  /** How many payments the income comes in, when it is one item paid several times (a salary); otherwise null. */
  payments: number | null;
  assets: AllocationAsset[];
  categories: AllocationCategory[];
  plans: AllocationPlan[];
  allocations: PlanAllocation[];
  /** The asset that gets what's left. */
  defaultAccountId: number | null;
  currency: string;
}) {
  const [fallback, setFallback] = useState(defaultAccountId ? String(defaultAccountId) : "");
  const [rows, setRows] = useState<Row[]>(() =>
    allocations.length
      ? allocations.map((a) => ({ key: ++next, target: a.targetPlanId !== null ? `p${a.targetPlanId}` : String(a.accountId), mode: a.mode, value: plainNumber(a.value), done: a.done }))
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
  // Spending plans, keyed as their rows' targets are: "p" and the plan id.
  const planById = new Map(plans.map((pl) => [`p${pl.id}`, pl]));
  const spent = new Map<string, number>();
  const planned = rows.reduce((s, r) => s + amountOf(r), 0);
  const left = total - planned;
  const segments = rows.map((r) => ({
    key: r.key, value: amountOf(r),
    color: byId.get(r.target)?.color ?? (planById.has(r.target) ? SPEND : "var(--ink-3)"),
    name: byId.get(r.target)?.name ?? planById.get(r.target)?.name ?? "Nothing picked yet",
  })).filter((s) => s.value > 0);
  for (const r of rows) if (planById.has(r.target) && amountOf(r) > 0) spent.set(r.target, (spent.get(r.target) ?? 0) + amountOf(r));
  const toSpending = [...spent.values()].reduce((t, n) => t + n, 0);
  const scale = Math.max(total, planned) || 1;
  const each = (n: number) => (payments ? ` · ${money(n / payments, currency)} each payment` : "");

  // The mix after: each asset's value now plus what this plan sends it, what's left going to the default asset.
  const added = new Map<string, number>();
  const add = (id: string, n: number) => { if (id && byId.has(id) && n > 0) added.set(id, (added.get(id) ?? 0) + n); };
  for (const r of rows) add(r.target, amountOf(r));
  if (left > 0) add(fallback, left);
  const nowTotal = assets.reduce((s, a) => s + a.value, 0);
  const afterTotal = nowTotal + [...added.values()].reduce((s, n) => s + n, 0);
  const share = (n: number, of: number) => (of > 0 ? n / of : 0);
  const p = (x: number) => `${(Math.round(x * 1000) / 10).toFixed(1)}%`;
  const mix = categories
    .map((c) => {
      const mine = assets.filter((a) => a.categoryId === c.id);
      const now = mine.reduce((s, a) => s + a.value, 0);
      const after = now + mine.reduce((s, a) => s + (added.get(String(a.id)) ?? 0), 0);
      return { ...c, now: share(now, nowTotal), after: share(after, afterTotal), gap: c.target === null ? null : c.target * afterTotal - after };
    })
    .filter((c) => c.now > 0 || c.after > 0 || (c.target ?? 0) > 0);

  return (
    <form action={action} className="card space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="text-lg">Where it goes</h2>
        <p className="text-xs text-ink-3">
          Plan where this money should go: pick an asset, or a spending plan to pay towards, and give it an amount, or a share of the total income. What isn&apos;t given a place is what&apos;s left. This is only a plan: nothing is moved. Tick a row once you&apos;ve sent its money there.
        </p>
      </div>

      {total <= 0 ? (
        <p className="text-sm text-ink-3">Add some income above first, then plan where it goes.</p>
      ) : (
        <>
          <div className="space-y-1.5 rounded-2xl bg-surface-2 p-3">
            <label className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">What&apos;s left goes to</span>
              <AssetSelect name="default" value={fallback} assets={assets} empty="Pick a default asset…" label="Asset for what's left"
                onChange={(v) => { setSaved(false); setFallback(v); }} />
            </label>
            {left > 0 && !fallback ? (
              <p className="text-xs font-semibold text-miss-text">Pick where the {money(left, currency)} left should go. Until then it isn&apos;t counted in the mix below.</p>
            ) : left > 0 ? (
              <p className="num text-xs text-ink-3">
                {money(left, currency)}{each(left)} goes to {byId.get(fallback)?.name}: {p(share(byId.get(fallback)?.value ?? 0, nowTotal))} → {p(share((byId.get(fallback)?.value ?? 0) + (added.get(fallback) ?? 0), afterTotal))} of your assets.
              </p>
            ) : (
              <p className="text-xs text-ink-3">Whatever the rows below don&apos;t take goes here, now or when they change.</p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-4">
            <Figure label="Income" value={money(total, currency)} hint={payments ? `${money(total / payments, currency)} each payment` : undefined} />
            <Figure label="Planned" value={money(planned, currency)} hint={`${Math.round((planned / total) * 100)}%${toSpending > 0 ? ` · ${money(toSpending, currency)} to spending` : ""}`} />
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
              const spend = planById.get(r.target);
              const amount = amountOf(r);
              return (
                <li key={r.key} className={`rounded-2xl border border-line p-3 ${r.done ? "bg-surface-2" : ""}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <input type="checkbox" checked={r.done} onChange={(e) => edit(r.key, { done: e.target.checked })}
                      aria-label={`Row ${i + 1} sent`} title="Ticked once the money has gone there" className="size-5 shrink-0 cursor-pointer accent-[var(--brand)]" />
                    <input type="hidden" name="done" value={r.done ? "1" : ""} />
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: asset?.color ?? (spend ? SPEND : "var(--line)") }} />
                    <AssetSelect name="target" value={r.target} assets={assets} plans={plans} empty="Pick an asset or plan…" label={`Asset or plan for row ${i + 1}`}
                      onChange={(v) => edit(r.key, { target: v })} />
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
                    <p className="num mt-1.5 pl-[2.875rem] text-xs text-ink-3">
                      {r.done && <span className="font-semibold text-go-text">Sent · </span>}
                      {r.mode === "percent" ? money(amount, currency) : `${Math.round((amount / total) * 1000) / 10}% of the income`}
                      {each(amount)}
                      {asset && (
                        <span className="block sm:inline">
                          <span className="hidden sm:inline"> · </span>
                          {asset.name}: <span className="font-semibold text-ink-2">{p(share(asset.value, nowTotal))} → {p(share(asset.value + (added.get(r.target) ?? 0), afterTotal))}</span> of your assets
                        </span>
                      )}
                      {spend && (
                        <span className="block sm:inline">
                          <span className="hidden sm:inline"> · </span>
                          {spend.toPay > 0 ? (
                            <>
                              {spend.name}: {money(spend.toPay, currency)} still to pay,{" "}
                              <span className={`font-semibold ${(spent.get(r.target) ?? 0) >= spend.toPay ? "text-go-text" : "text-ink-2"}`}>
                                {(spent.get(r.target) ?? 0) >= spend.toPay ? "fully covered" : `${Math.round(((spent.get(r.target) ?? 0) / spend.toPay) * 100)}% covered`}
                              </span>
                              {(spent.get(r.target) ?? 0) > spend.toPay && ` (${money((spent.get(r.target) ?? 0) - spend.toPay, currency)} more than it needs)`}
                            </>
                          ) : `${spend.name} has nothing left to pay`}
                        </span>
                      )}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <button type="button" onClick={() => { setSaved(false); setRows((rs) => [...rs, blank()]); }} className="btn btn-quiet">+ Add a target</button>

          {mix.length > 0 && (
            <div>
              <h3 className="text-sm font-bold">Your mix after this income</h3>
              <p className="mb-2 text-xs text-ink-3">
                Share of all your assets ({money(nowTotal, currency)} now, {money(afterTotal, currency)} after), by category, against the targets set on the Allocation page. Money sent to spending plans is spent, so it isn&apos;t added. It changes as you type.
              </p>
              <ul className="divide-y divide-line rounded-2xl border border-line">
                {mix.map((c) => {
                  const off = (x: number) => (c.target === null ? 0 : Math.abs(x - c.target));
                  const moved = Math.abs(c.after - c.now) > 0.0005;
                  const better = c.target !== null && moved && off(c.after) < off(c.now);
                  const worse = c.target !== null && moved && off(c.after) > off(c.now) && off(c.after) > ON_TARGET;
                  const onTarget = c.target !== null && off(c.after) <= ON_TARGET;
                  return (
                    <li key={c.id} className="space-y-1.5 px-3 py-2.5">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
                        <span className="flex min-w-0 flex-1 items-center gap-2 font-semibold">
                          <span className="size-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
                          <span className="truncate">{c.name}</span>
                        </span>
                        <span className="num">
                          <span className="text-ink-3">{p(c.now)} → </span>
                          <span className={`font-bold ${better || onTarget ? "text-go-text" : worse ? "text-miss-text" : ""}`}>{p(c.after)}</span>
                          {c.target !== null && <span className="text-ink-3"> · target {p(c.target)}</span>}
                        </span>
                      </div>
                      <div className="relative h-2 rounded-full bg-surface-2">
                        <span className="absolute inset-y-0 left-0 rounded-full opacity-35" style={{ width: `${Math.min(c.now, 1) * 100}%`, background: c.color }} />
                        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(c.after, 1) * 100}%`, background: c.color, opacity: 0.9 }} />
                        {c.target !== null && <span className="absolute -inset-y-1 w-0.5 rounded bg-ink" style={{ left: `${Math.min(c.target, 1) * 100}%` }} title={`Target ${p(c.target)}`} />}
                      </div>
                      {c.gap !== null && Math.abs(c.after - c.target!) > ON_TARGET && (
                        <p className="num text-xs text-ink-3">
                          {c.gap > 0 ? `${money(c.gap, currency)} more would bring it to target` : `${money(-c.gap, currency)} over target`}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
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

/** A dropdown of the assets, grouped by category, then any spending plans. Archived ones are only listed when already picked. */
function AssetSelect({ name, value, assets, plans = [], empty, label, onChange }: {
  name: string; value: string; assets: AllocationAsset[]; plans?: AllocationPlan[]; empty: string; label: string; onChange: (v: string) => void;
}) {
  const spending = plans.filter((pl) => !pl.archived || `p${pl.id}` === value);
  return (
    <select name={name} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className="field min-w-0 flex-1 basis-48">
      <option value="">{empty}</option>
      {groupBy(assets, (a) => a.categoryId).map(({ key, items }) => {
        const shown = items.filter((a) => !a.archived || String(a.id) === value);
        return shown.length > 0 && (
          <optgroup key={key} label={items[0].category}>
            {shown.map((a) => <option key={a.id} value={a.id}>{a.name}{a.archived ? " (archived)" : ""}</option>)}
          </optgroup>
        );
      })}
      {spending.length > 0 && (
        <optgroup label="Spending plans">
          {spending.map((pl) => <option key={pl.id} value={`p${pl.id}`}>{pl.name}{pl.archived ? " (archived)" : ""}</option>)}
        </optgroup>
      )}
    </select>
  );
}
