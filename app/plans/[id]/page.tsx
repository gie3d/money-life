import Link from "next/link";
import { notFound } from "next/navigation";
import Breadcrumb from "@/components/Breadcrumb";
import ConfirmDelete from "@/components/ConfirmDelete";
import { ADD_DEBT_HREF, looksLikeLoan } from "@/lib/guidance";
import EditPlanItem from "@/components/EditPlanItem";
import FundingForm from "@/components/FundingForm";
import IncomeAllocation, { type AllocationAsset, type AllocationCategory, type AllocationPlan } from "@/components/IncomeAllocation";
import PlanChart from "@/components/PlanChart";
import PlanItemForm from "@/components/PlanItemForm";
import PlanSettings from "@/components/PlanSettings";
import PlanTitle from "@/components/PlanTitle";
import ItemDone from "@/components/ItemDone";
import Markdown from "@/components/Markdown";
import NotesEditor from "@/components/NotesEditor";
import { deletePlan, deletePlanItem, setPlanArchived, updatePlanNotes } from "@/app/actions/plans";
import { getPlan, listAccounts, listCategories, listEntries, listPlanAllocations, listPlanAssets, listPlanItems, listPlans, listPrices, listTrades } from "@/lib/data";
import { sortByCategory } from "@/lib/group";
import { day, money, monthLabel, tone } from "@/lib/format";
import { finish, incomePayments, monthsText, payments, schedule } from "@/lib/plan";
import { holdings } from "@/lib/portfolio";
import { requireUser } from "@/lib/session";
import { FREQUENCIES, labelOf, type Plan, type PlanAllocation, type PlanItem } from "@/lib/types";

export async function generateMetadata({ params }: PageProps<"/plans/[id]">) {
  const user = await requireUser();
  const plan = await getPlan(user.id, Number((await params).id) || 0);
  return { title: plan?.name ?? "Plan" };
}

export default async function PlanPage({ params }: PageProps<"/plans/[id]">) {
  const user = await requireUser();
  const id = Number((await params).id);
  const plan = Number.isInteger(id) ? await getPlan(user.id, id) : null;
  if (!plan) notFound();

  const cur = user.currency;
  const [items, funding, accounts, entries, trades, prices, categories] = await Promise.all([
    listPlanItems(user.id, plan.id), listPlanAssets(user.id),
    listAccounts(user.id), listEntries(user.id), listTrades(user.id), listPrices(user.id), listCategories(user.id),
  ]);
  if (plan.kind === "income") {
    const [allocations, everyAccount, plans, everyItem] = await Promise.all([
      listPlanAllocations(user.id, plan.id), listAccounts(user.id, true), listPlans(user.id), listPlanItems(user.id),
    ]);
    // Spending plans a row can pay towards, with what is still to pay from today on.
    const today = new Date().toISOString().slice(0, 10);
    const picked = new Set(allocations.map((a) => a.targetPlanId));
    const spending = plans
      .filter((p) => p.kind === "expense" && (!p.archived || picked.has(p.id)))
      .map((p) => ({
        id: p.id, name: p.name, archived: p.archived,
        toPay: payments(everyItem.filter((i) => i.planId === p.id)).filter((x) => x.date >= today).reduce((t, x) => t + x.amount, 0),
      }));
    // What each asset is worth now, archived ones left out as on the Allocation page, to show the mix after.
    const worth = new Map(holdings(accounts, entries, trades, prices).map((h) => [h.account.id, h.value]));
    const targets = sortByCategory(everyAccount, (a) => a.categoryId, categories).map((a) => ({
      id: a.id, name: a.name, color: a.categoryColor, categoryId: a.categoryId, category: a.categoryName, archived: a.archived,
      value: a.archived ? 0 : worth.get(a.id) ?? 0,
    }));
    const mix = categories.map((c) => ({ id: c.id, name: c.name, color: c.color, target: c.target }));
    return <IncomePlan plan={plan} items={items} currency={cur} allocation={{ allocations, targets, categories: mix, spending }} />;
  }
  const held = holdings(accounts, entries, trades, prices);
  const chosen = new Set(funding.get(plan.id) ?? []);
  const funds = held.filter((h) => chosen.has(h.account.id)).reduce((s, h) => s + h.value, 0);

  const today = new Date().toISOString().slice(0, 10);
  const costItems = items;
  const all = payments(items);
  const end = finish(all, today);
  const s = schedule(all, funds, plan.monthlySaving, today);
  const fundingAssets = sortByCategory(accounts, (a) => a.categoryId, categories).map((a) => ({
    id: a.id,
    name: a.name,
    color: a.categoryColor,
    categoryId: a.categoryId,
    category: a.categoryName,
    value: held.find((h) => h.account.id === a.id)?.value ?? 0,
    checked: chosen.has(a.id),
  }));

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      <Breadcrumb items={[{ label: "Plan – Spending", href: "/plans" }, ...(plan.archived ? [{ label: "All plans", href: "/plans/all" }] : []), { label: plan.name }]} />
      <PlanTitle planId={plan.id} name={plan.name} archived={plan.archived} />
      {plan.archived && (
        <p className="rounded-xl bg-surface-2 px-4 py-2.5 text-sm text-ink-2">
          This plan is archived: it&apos;s kept, but not shown on the Plans page or counted in the forecast on Home.
        </p>
      )}

      {plan.notes ? (
        <section className="card p-5 sm:p-6">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-lg">Notes</h2>
            <NotesEditor notes={plan.notes} save={updatePlanNotes.bind(null, plan.id)} placeholder="What it's for, quotes, links, decisions…" />
          </div>
          <Markdown>{plan.notes}</Markdown>
        </section>
      ) : (
        <div className="flex items-center gap-3 text-sm text-ink-3">
          <NotesEditor notes={null} save={updatePlanNotes.bind(null, plan.id)} placeholder="What it's for, quotes, links, decisions…" />
          <span>Keep details about this plan here: what it&apos;s for, quotes, links, decisions.</span>
        </div>
      )}

      <section className="card grid grid-cols-2 gap-4 p-5 sm:grid-cols-3 sm:p-6 lg:grid-cols-5">
        <Figure label="Total cost" value={money(s.total, cur)} />
        <Figure label="Still to pay" value={money(s.remaining, cur)} />
        {end && <Figure label={end.done ? "Finished" : "Finishes"} value={day(end.date)} hint={end.done ? undefined : `in ${monthsText(end.monthsLeft)}`} />}
        <Figure label="Funds today" value={money(funds, cur)} hint={plan.monthlySaving > 0 ? `+ ${money(plan.monthlySaving, cur)} a month` : undefined} />
        {s.low ? (
          <Figure
            label={s.shortFrom ? "Short by up to" : "Left at the tightest"}
            value={money(Math.abs(s.low.balance), cur)}
            hint={s.shortFrom ? `from ${monthLabel(s.shortFrom)}` : monthLabel(s.low.month)}
            cls={tone(s.low.balance)}
          />
        ) : (
          <Figure label="Status" value={costItems.length === 0 ? "No costs yet" : "All paid"} />
        )}
      </section>

      {s.rows.length > 0 && (
        <section className="card p-4 sm:p-6">
          <h2 className="mb-1 text-lg">Month by month</h2>
          <p className="mb-3 text-xs text-ink-3">The bars are what you pay each month. The line is the funds left after paying it. Under the dashed zero line, the plan isn&apos;t covered yet.</p>
          <PlanChart rows={s.rows} currency={cur} />
        </section>
      )}

      <PlanItemForm planId={plan.id} currency={cur} />

      {costItems.some((i) => looksLikeLoan(i.name)) && (
        <p role="note" className="rounded-xl bg-brand-soft px-4 py-3 text-sm text-ink-2">
          <span className="font-semibold text-ink">{costItems.filter((i) => looksLikeLoan(i.name)).map((i) => i.name).join(", ")} {costItems.filter((i) => looksLikeLoan(i.name)).length === 1 ? "looks like a loan payment" : "look like loan payments"}.</span>{" "}
          As costs here they&apos;re taken off your forecast as money spent, though paying down a loan doesn&apos;t make you poorer.{" "}
          <Link href={ADD_DEBT_HREF} className="font-semibold text-brand-dk underline">Add the loan as a debt</Link>, then delete those costs.
        </p>
      )}

      {costItems.length > 0 && (
        <p className="card px-4 py-3 text-sm text-ink-2 sm:px-6">
          <span className="font-semibold text-ink">Borrowing for part of it?</span> Keep what you pay yourself here (a down payment, say), and{" "}
          <Link href={ADD_DEBT_HREF} className="font-semibold text-brand-dk">add the loan as a debt</Link> once you take it. Its installments then
          pay down the debt rather than count as costs, so they aren&apos;t taken off your forecast twice.
        </p>
      )}

      {costItems.length > 0 && (
        <section className="card divide-y divide-line">
          <h2 className="p-4 text-lg sm:px-6">Costs</h2>
          {costItems.map((it) => (
            <div key={it.id} className="flex items-center gap-3 px-4 py-3 sm:px-6">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{it.name}</p>
                <p className="text-xs text-ink-3">
                  {it.frequency === "once"
                    ? day(it.startDate)
                    : `${labelOf(FREQUENCIES, it.frequency)} · ${it.occurrences} payments from ${day(it.startDate)}`}
                </p>
              </div>
              <div className="text-right">
                <p className="num font-semibold">{money(it.amount * it.occurrences, cur)}</p>
                {it.occurrences > 1 && <p className="num text-xs text-ink-3">{money(it.amount, cur)} each</p>}
              </div>
              <EditPlanItem item={it} currency={cur} />
              <ConfirmDelete
                action={deletePlanItem.bind(null, it.id)}
                title={`Delete ${it.name}?`}
                message="This cost, and all of its payments, will be removed from the plan."
                triggerLabel={`Delete ${it.name}`}
                triggerClassName="grid size-8 place-items-center rounded-full text-ink-3 hover:bg-surface-2"
              >
                ×
              </ConfirmDelete>
            </div>
          ))}
        </section>
      )}

      <FundingForm planId={plan.id} assets={fundingAssets} currency={cur} />
      <PlanSettings plan={plan} currency={cur} />

      {s.rows.length > 0 && (
        <section className="card overflow-hidden">
          <h2 className="p-4 text-lg sm:px-6">Schedule</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="eyebrow border-y border-line text-left">
                  <th className="py-2 pl-4 sm:pl-6">Month</th>
                  <th className="py-2">To pay</th>
                  <th className="py-2 text-right">This month</th>
                  <th className="py-2 text-right">Paid so far</th>
                  <th className="py-2 pr-4 text-right sm:pr-6">Funds left</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {s.rows.filter((r) => r.payments.length > 0).map((r) => (
                  <tr key={r.month}>
                    <td className="py-3 pl-4 font-semibold sm:pl-6">{monthLabel(r.month)}</td>
                    <td className="py-3 text-ink-2">{r.payments.map((p) => `${p.name} (${day(p.date, false)})`).join(", ")}</td>
                    <td className="num py-3 text-right">{money(r.spend, cur)}</td>
                    <td className="num py-3 text-right">{money(r.cumulative, cur)}</td>
                    <td className={`num py-3 pr-4 text-right font-semibold sm:pr-6 ${tone(r.balance)}`}>{money(r.balance, cur)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {s.past.length > 0 && (
            <p className="border-t border-line p-4 text-xs text-ink-3 sm:px-6">
              {s.past.length} {s.past.length === 1 ? "payment" : "payments"} ({money(s.past.reduce((t, p) => t + p.amount, 0), cur)}) are dated before today, so they count as already paid and aren&apos;t taken from today&apos;s funds again.
            </p>
          )}
        </section>
      )}

      <div className="flex flex-wrap gap-2">
      <form action={setPlanArchived.bind(null, plan.id, !plan.archived)}>
        <button className="btn btn-quiet">{plan.archived ? "Bring back" : "Archive plan"}</button>
      </form>
      <ConfirmDelete
        action={deletePlan.bind(null, plan.id)}
        title={`Delete ${plan.name}?`}
        message="The plan and all of its costs will be deleted. Your assets aren't touched."
        confirmLabel="Delete plan"
        triggerClassName="btn btn-quiet text-miss-text"
      >
        Delete plan
      </ConfirmDelete>
      </div>
    </div>
  );
}

function Figure({ label, value, hint, cls = "" }: { label: string; value: string; hint?: string; cls?: string }) {
  return (
    <div>
      <p className="eyebrow">{label}</p>
      <p className={`num text-xl font-bold ${cls}`}>{value}</p>
      {hint && <p className={`num text-xs ${cls || "text-ink-3"}`}>{hint}</p>}
    </div>
  );
}

/** An income plan: money coming in (a salary, a bonus), with no funds or schedule to cover. */
function IncomePlan({ plan, items, currency: cur, allocation }: {
  plan: Plan; items: PlanItem[]; currency: string; allocation: { allocations: PlanAllocation[]; targets: AllocationAsset[]; categories: AllocationCategory[]; spending: AllocationPlan[] };
}) {
  const today = new Date().toISOString().slice(0, 10);
  const all = incomePayments(items);
  const coming = all.filter((p) => p.date >= today);
  const total = all.reduce((t, p) => t + p.amount, 0);
  const remaining = coming.reduce((t, p) => t + p.amount, 0);
  const next = coming[0];
  const end = finish(all, today);
  const year = today.slice(0, 4);
  const thisYear = coming.filter((p) => p.date.startsWith(year)).reduce((t, p) => t + p.amount, 0);

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      <Breadcrumb items={[{ label: "Plan – Income", href: "/plans?tab=income" }, ...(plan.archived ? [{ label: "All plans", href: "/plans/all" }] : []), { label: plan.name }]} />
      <PlanTitle planId={plan.id} name={plan.name} archived={plan.archived} />
      {plan.archived && (
        <p className="rounded-xl bg-surface-2 px-4 py-2.5 text-sm text-ink-2">
          This plan is archived: it&apos;s kept, but not shown on the Plans page or counted in the forecast on Home.
        </p>
      )}

      {plan.notes ? (
        <section className="card p-5 sm:p-6">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-lg">Notes</h2>
            <NotesEditor notes={plan.notes} save={updatePlanNotes.bind(null, plan.id)} placeholder="Where it comes from, contract, raise dates…" />
          </div>
          <Markdown>{plan.notes}</Markdown>
        </section>
      ) : (
        <div className="flex items-center gap-3 text-sm text-ink-3">
          <NotesEditor notes={null} save={updatePlanNotes.bind(null, plan.id)} placeholder="Where it comes from, contract, raise dates…" />
          <span>Keep details about this income here.</span>
        </div>
      )}

      <section className="card grid grid-cols-2 gap-4 p-5 sm:grid-cols-4 sm:p-6">
        <Figure label="Total income" value={money(total, cur)} />
        <Figure label="Still to come" value={money(remaining, cur)} hint={next ? `next ${day(next.date)}` : undefined} />
        <Figure label="Still to come this year" value={money(thisYear, cur)} hint={`to Dec 31, ${year}`} />
        {end ? <Figure label={end.done ? "Finished" : "Last payment"} value={day(end.date)} hint={end.done ? undefined : `in ${monthsText(end.monthsLeft)}`} /> : <Figure label="Status" value="No income yet" />}
      </section>

      <PlanItemForm planId={plan.id} currency={cur} kind="income" />

      {items.length > 0 && (
        <section className="card divide-y divide-line">
          <h2 className="p-4 text-lg sm:px-6">Income</h2>
          {items.map((it) => (
            <div key={it.id} className={`flex items-center gap-3 px-4 py-3 sm:px-6 ${it.done ? "bg-surface-2" : ""}`}>
              <ItemDone itemId={it.id} done={it.done} label={`${it.name} received`} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{it.name}</p>
                <p className="text-xs text-ink-3">
                  {it.done && <span className="font-semibold text-go-text">Received · </span>}
                  {it.frequency === "once"
                    ? `One-time · ${day(it.startDate)}`
                    : `Recurring, ${it.frequency === "yearly" ? "every year" : "every month"} · ${it.occurrences} payments from ${day(it.startDate)}`}
                </p>
              </div>
              <div className="text-right">
                <p className="num font-semibold text-go-text">+{money(it.amount * it.occurrences, cur)}</p>
                {it.occurrences > 1 && <p className="num text-xs text-ink-3">{money(it.amount, cur)} each</p>}
              </div>
              <EditPlanItem item={it} currency={cur} />
              <ConfirmDelete
                action={deletePlanItem.bind(null, it.id)}
                title={`Delete ${it.name}?`}
                message="This income, and all of its payments, will be removed from the plan."
                triggerLabel={`Delete ${it.name}`}
                triggerClassName="grid size-8 place-items-center rounded-full text-ink-3 hover:bg-surface-2"
              >
                ×
              </ConfirmDelete>
            </div>
          ))}
        </section>
      )}

      <IncomeAllocation planId={plan.id} total={total} payments={items.length === 1 && items[0].occurrences > 1 ? items[0].occurrences : null}
        assets={allocation.targets} categories={allocation.categories} plans={allocation.spending} allocations={allocation.allocations} defaultAccountId={plan.defaultAccountId} currency={cur} />

      <div className="flex flex-wrap gap-2">
        <form action={setPlanArchived.bind(null, plan.id, !plan.archived)}>
          <button className="btn btn-quiet">{plan.archived ? "Bring back" : "Archive plan"}</button>
        </form>
        <ConfirmDelete
          action={deletePlan.bind(null, plan.id)}
          title={`Delete ${plan.name}?`}
          message="The plan and all of its income will be deleted. Your assets aren't touched."
          confirmLabel="Delete plan"
          triggerClassName="btn btn-quiet text-miss-text"
        >
          Delete plan
        </ConfirmDelete>
      </div>
    </div>
  );
}
