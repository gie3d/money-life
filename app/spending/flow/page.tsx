import type { Metadata } from "next";
import Link from "next/link";
import Info from "@/components/Info";
import SectionTabs from "@/components/SectionTabs";
import { PeriodBars } from "@/components/SpendingCharts";
import { listAccounts, listBills, listCategories, listEntries, listHobbySpending, listMonthlyIncome, listMonthlySpending, listPrices, listTrades } from "@/lib/data";
import { monthFlows, type FlowAsset } from "@/lib/flow";
import { money, monthLabel, signedMoney, tone } from "@/lib/format";
import { accountEntries } from "@/lib/portfolio";
import { requireUser } from "@/lib/session";
import { isMonth, shiftMonth } from "@/lib/spending";
import { isDebt, isInvestment } from "@/lib/types";

export const metadata: Metadata = { title: "Money flow" };

// Spent is the neutral backdrop; the two that matter read against it (checked for colour-blind separation).
const SPENT = "#8e8e93";
const SAVED = "#0a84ff";
const GAP = "#c2410c";

/** "Nov", with the year on January and on the first bar: "Jan ’26". */
const shortMonth = (m: string, first: boolean) => {
  const name = new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
  return first || m.endsWith("-01") ? `${name} ’${m.slice(2, 4)}` : name;
};

/**
 * Where each month's money went: the income, what was spent, and what your assets took in. What's left over between
 * them is money the app can't see, which is the point: it shows spending that wasn't logged or balances out of date.
 */
export default async function MoneyFlowPage({ searchParams }: PageProps<"/spending/flow">) {
  const user = await requireUser();
  const cur = user.currency;
  const today = new Date().toISOString().slice(0, 10);
  const thisMonth = today.slice(0, 7);
  const sp = await searchParams;

  // Archived assets count too: money moved through them while they were in use.
  const [accounts, entries, trades, prices, categories, income, everyday, hobbies, bills] = await Promise.all([
    listAccounts(user.id, true), listEntries(user.id), listTrades(user.id), listPrices(user.id), listCategories(user.id),
    listMonthlyIncome(user.id), listMonthlySpending(user.id), listHobbySpending(user.id), listBills(user.id),
  ]);
  const assets: FlowAsset[] = accounts.map((a) => {
    const own = trades.filter((t) => t.accountId === a.id);
    // An investment that began with a purchase was bought with money from somewhere; one that began with a total
    // (or a transfer in) was already held.
    const firstTrade = [...own].sort((x, y) => x.date.localeCompare(y.date))[0];
    return {
      id: a.id, categoryId: a.categoryId, investment: isInvestment(a),
      firstIsFlow: isInvestment(a) && !!firstTrade && !firstTrade.total && !firstTrade.transfer,
      entries: accountEntries(a, entries, trades, prices),
    };
  });

  // From the first month anything was recorded, assets or spending, to this one.
  const firsts = [...assets.flatMap((a) => a.entries.map((e) => e.date.slice(0, 7))), ...income.map((i) => i.month), ...everyday.map((r) => r.month)].sort();
  if (firsts.length === 0) {
    return (
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
        <SectionTabs section="spending" current="/spending/flow" />
        <div className="card p-8 text-center">
          <h1 className="text-2xl">Nothing to follow yet</h1>
          <p className="mx-auto mt-2 max-w-md text-ink-3">Record your assets and a month&apos;s income and spending, and this page shows where the money went.</p>
          <Link href="/spending" className="btn mt-6">Record a month</Link>
        </div>
      </div>
    );
  }
  const flows = monthFlows(firsts[0] < shiftMonth(thisMonth, -23) ? shiftMonth(thisMonth, -23) : firsts[0], today, assets, income, everyday, hobbies, bills);
  // The last whole month by default: this one is still being filled in.
  const fallback = flows.length > 1 ? flows[flows.length - 2].month : thisMonth;
  const month = isMonth(sp.month) && flows.some((f) => f.month === sp.month) ? sp.month : fallback;
  const f = flows.find((x) => x.month === month)!;
  const href = (m: string) => `/spending/flow?month=${m}`;
  const catOf = new Map(categories.map((c) => [c.id, c]));

  const shown = flows.slice(-12);
  const bars = shown.map((x, i) => ({
    key: x.month, label: shortMonth(x.month, i === 0), href: href(x.month),
    segments: [
      { label: "Spent", color: SPENT, value: x.spent },
      { label: "Into your assets", color: SAVED, value: Math.max(0, x.saved) },
      { label: "Not accounted for", color: GAP, value: Math.max(0, x.unaccounted ?? 0) },
    ],
  }));
  const withIncome = flows.filter((x) => x.unaccounted !== null && !x.partial).slice(-6);
  const gapAvg = withIncome.length > 0 ? withIncome.reduce((s, x) => s + x.unaccounted!, 0) / withIncome.length : null;
  const stale = f.balances - f.updated;

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      <SectionTabs section="spending" current="/spending/flow" />
      <div>
        <h1 className="text-3xl">Money flow</h1>
        <p className="mt-1 text-sm text-ink-3">
          Where each month&apos;s income went: what you spent, what reached your assets, and what the app can&apos;t see. Then how your net worth moved, and why.
        </p>
      </div>

      <PeriodBars
        title="Month by month"
        hint={`Each bar is what you spent, what your assets took in, and what isn't accounted for. Pick a month to see it in detail.${gapAvg !== null ? "" : " Add each month's income on Everyday to see the gap."}`}
        bars={bars} selected={month} currency={cur}
        legend={[{ label: "Spent", color: SPENT }, { label: "Into your assets", color: SAVED }, { label: "Not accounted for", color: GAP }]}
      />

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="flex items-center gap-2 text-lg">
            {monthLabel(month)}{f.partial && <span className="text-sm font-normal text-ink-3">so far</span>}
            <Info label="How this is worked out">
              Income and spending come from the Spending pages: everyday spending, hobbies bought that month, and bills at their monthly cost (a yearly bill counts a twelfth each month), as in the savings rate on Home.
              What your assets took in is the change in every balance over the month (cash, saving, and debts: paying one off counts as saving), plus the money that went into investments through buys and sales. Market moves aren&apos;t counted, and money moved between your own assets cancels out.
              An asset&apos;s first balance is taken as what you already had, not as money saved; an investment&apos;s first purchase counts as money put in.
            </Info>
          </h2>
          <nav className="flex gap-1.5 text-sm" aria-label="Month">
            {flows[0].month < month && <Link href={href(shiftMonth(month, -1))} className="rounded-full bg-surface-2 px-3 py-1 font-semibold text-ink-2">← {shortMonth(shiftMonth(month, -1), false)}</Link>}
            {month < flows[flows.length - 1].month && <Link href={href(shiftMonth(month, 1))} className="rounded-full bg-surface-2 px-3 py-1 font-semibold text-ink-2">{shortMonth(shiftMonth(month, 1), false)} →</Link>}
          </nav>
        </div>

        <dl className="num mt-4 max-w-xl divide-y divide-line text-sm">
          <Row label="Income" value={f.income === null ? "Not recorded" : money(f.income, cur)} strong muted={f.income === null} />
          {/* Everyday spending always shows (nothing logged is worth seeing); the others only when there's some. */}
          <Row label="Everyday spending" value={`−${money(f.everyday, cur)}`} indent />
          {f.hobbies > 0 && <Row label="Hobbies" value={`−${money(f.hobbies, cur)}`} indent />}
          {f.bills > 0 && <Row label="Bills" value={`−${money(f.bills, cur)}`} indent />}
          {f.left !== null && <Row label="Left after spending" value={money(f.left, cur)} strong />}
          <Row label="Into your assets" value={signedMoney(f.saved, cur)} strong cls={f.saved < 0 ? "text-miss-text" : ""} />
          {f.byCategory.map((c) => {
            const cat = catOf.get(c.categoryId);
            const debt = cat ? isDebt(cat) : false;
            return (
              <Row key={c.categoryId} indent dot={cat?.color}
                label={debt ? (c.amount >= 0 ? `${cat!.name}: paid down` : `${cat!.name}: borrowed`) : (cat?.name ?? "Other")}
                value={signedMoney(c.amount, cur)} />
            );
          })}
          {f.unaccounted !== null && (
            <Row label="Not accounted for" value={signedMoney(f.unaccounted, cur)} strong
              cls={Math.abs(f.unaccounted) < 0.005 ? "" : f.unaccounted > 0 ? "text-miss-text" : "text-go-text"} dot={GAP} />
          )}
        </dl>

        <div className="mt-4 space-y-2 text-sm">
          {f.income === null ? (
            <p className="rounded-xl bg-surface-2 px-4 py-3 text-ink-2">
              No income is recorded for {monthLabel(month)}, so there&apos;s nothing to check the rest against.{" "}
              <Link href={`/spending?month=${month}`} className="font-semibold text-brand-dk">Add it on Everyday</Link>.
            </p>
          ) : f.unaccounted !== null && Math.abs(f.unaccounted) >= 0.005 && (
            <p className="rounded-xl bg-surface-2 px-4 py-3 text-ink-2">
              {f.unaccounted > 0 ? (
                <><span className="font-semibold">{money(f.unaccounted, cur)} left your income but didn&apos;t reach your assets.</span> Most often it&apos;s spending that wasn&apos;t logged, a balance not brought up to date, or interest and fees on a debt.</>
              ) : (
                <><span className="font-semibold">Your assets took in {money(-f.unaccounted, cur)} more than your income left.</span> Most often it&apos;s income that wasn&apos;t logged (a bonus, a refund, interest), or spending logged twice.</>
              )}
            </p>
          )}
          {stale > 0 && (
            <p className="rounded-xl bg-miss-soft px-4 py-3 text-miss-text">
              {stale} of your {f.balances} {f.balances === 1 ? "balance has" : "balances have"} no record in {monthLabel(month)}, so any money that moved through {stale === 1 ? "it" : "them"} can&apos;t be seen here.{" "}
              <Link href="/update" className="font-semibold underline">Update balances</Link>
            </p>
          )}
          {gapAvg !== null && (
            <p className="text-xs text-ink-3">
              Over the last {withIncome.length} whole {withIncome.length === 1 ? "month" : "months"} with income recorded, {gapAvg >= 0 ? `${money(gapAvg, cur)} a month wasn't accounted for` : `your assets took in ${money(-gapAvg, cur)} a month more than your income left`} on average.
            </p>
          )}
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg">
          Your net worth in {monthLabel(month)}{f.partial && <span className="text-sm font-normal text-ink-3">so far</span>}
          <Info label="About this breakdown">
            How net worth moved from the end of the month before to the end of this one, and why. Saved is what your assets took in, as above.
            Markets is your investments rising or falling on their own, without the money you put in or took out. Newly tracked is what an asset already held when you first recorded it this month: it was yours already, so it isn&apos;t saving or growth.
            Interest on a balance (and on a debt) is part of its change, so it counts under saved.
          </Info>
        </h2>
        <p className="text-xs text-ink-3">Did it change because you saved, or because markets moved?</p>
        <Bridge cur={cur} start={f.start} end={f.end} steps={[
          { label: "Saved", hint: "what your assets took in", value: f.saved },
          { label: "Markets", hint: "investments on their own", value: f.market },
          ...(Math.abs(f.added) >= 0.005 ? [{ label: "Newly tracked", hint: "already yours, first recorded", value: f.added }] : []),
        ]} />

        <div className="mt-6 overflow-x-auto">
          <table className="num w-full min-w-[34rem] text-sm">
            <caption className="mb-2 text-left text-sm font-semibold text-ink">Month by month</caption>
            <thead>
              <tr className="border-b border-line text-xs text-ink-3">
                <th className="py-2 text-left font-semibold">Month</th>
                <th className="py-2 text-right font-semibold">Saved</th>
                <th className="py-2 text-right font-semibold">Markets</th>
                <th className="py-2 text-right font-semibold">Newly tracked</th>
                <th className="py-2 text-right font-semibold">Change</th>
                <th className="py-2 text-right font-semibold">Net worth</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shown.slice().reverse().map((x) => {
                const signed = (n: number) => (Math.abs(n) < 0.005 ? <span className="text-ink-3">—</span> : <span className={tone(n)}>{signedMoney(n, cur)}</span>);
                return (
                  <tr key={x.month} className={x.month === month ? "bg-surface-2 font-semibold" : ""}>
                    <td className="py-2 text-left"><Link href={href(x.month)} className="hover:underline">{monthLabel(x.month)}</Link>{x.partial && <span className="text-xs text-ink-3"> so far</span>}</td>
                    <td className="py-2 text-right">{signed(x.saved)}</td>
                    <td className="py-2 text-right">{signed(x.market)}</td>
                    <td className="py-2 text-right">{signed(x.added)}</td>
                    <td className="py-2 text-right">{signed(x.end - x.start)}</td>
                    <td className="py-2 text-right">{money(x.end, cur)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/**
 * From one net worth to the next: each step a bar to the right (up) or left (down) of a centre line, scaled to the
 * largest step, with its amount written beside it so the sign never rests on colour alone.
 */
function Bridge({ cur, start, end, steps }: { cur: string; start: number; end: number; steps: { label: string; hint: string; value: number }[] }) {
  const max = Math.max(...steps.map((x) => Math.abs(x.value)), 1);
  return (
    <div className="num mt-4 max-w-2xl text-sm">
      <div className="flex items-center justify-between border-b border-line py-2">
        <span className="font-semibold">Start of the month</span>
        <span className="font-bold">{money(start, cur)}</span>
      </div>
      {steps.map((x) => {
        const w = `${(Math.abs(x.value) / max) * 50}%`;
        return (
          <div key={x.label} className="grid grid-cols-[8.5rem_1fr_auto] items-center gap-3 border-b border-line py-2 sm:grid-cols-[11rem_1fr_auto]">
            <span>
              <span className="block">{x.label}</span>
              <span className="block text-xs text-ink-3">{x.hint}</span>
            </span>
            <span className="relative h-3" aria-hidden>
              <span className="absolute inset-y-[-4px] left-1/2 w-px bg-line" />
              {Math.abs(x.value) >= 0.005 && (
                <span className={`absolute inset-y-0 rounded-[4px] ${x.value > 0 ? "left-1/2 bg-go" : "right-1/2 bg-miss"}`} style={{ width: w }} />
              )}
            </span>
            <span className={`w-32 text-right font-semibold ${tone(x.value)}`}>{signedMoney(x.value, cur)}</span>
          </div>
        );
      })}
      <div className="flex items-center justify-between py-2">
        <span className="font-semibold">End of the month</span>
        <span className="font-bold">{money(end, cur)} <span className={`text-xs font-semibold ${tone(end - start)}`}>({signedMoney(end - start, cur)})</span></span>
      </div>
    </div>
  );
}

function Row({ label, value, strong = false, indent = false, muted = false, cls = "", dot }: {
  label: string; value: string; strong?: boolean; indent?: boolean; muted?: boolean; cls?: string; dot?: string;
}) {
  return (
    <div className={`flex items-center justify-between gap-4 py-2 ${indent ? "pl-5 text-ink-2" : ""}`}>
      <dt className={`flex items-center gap-2 ${strong ? "font-semibold text-ink" : ""}`}>
        {dot && <span className="size-2.5 shrink-0 rounded-full" style={{ background: dot }} aria-hidden />}
        {label}
      </dt>
      <dd className={`${strong ? "font-bold" : ""} ${muted ? "text-ink-3" : ""} ${cls}`}>{value}</dd>
    </div>
  );
}
