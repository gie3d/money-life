import type { Metadata } from "next";
import Link from "next/link";
import SectionTabs from "@/components/SectionTabs";
import SortableAssets from "@/components/SortableAssets";
import AccountForm from "@/components/AccountForm";
import WhereItGoes from "@/components/WhereItGoes";
import Info from "@/components/Info";
import TrendCell from "@/components/TrendCell";
import ReturnBars from "@/components/ReturnBars";
import { listAccounts, listCategories, listEntries, listPrices, listTrades } from "@/lib/data";
import { compactMoney, day, money, pct, signedCompact, signedMoney, tone, unitPrice, units } from "@/lib/format";
import { balanceTrend, sixMonthTrend } from "@/lib/trend";
import { accountEntries, holdings } from "@/lib/portfolio";
import { yearlyReturn } from "@/lib/xirr";
import { requireUser } from "@/lib/session";
import { isDebt, isInvestment, labelOf, LIQUIDITY, TYPES } from "@/lib/types";

export const metadata: Metadata = { title: "Assets" };

export default async function AccountsPage({ searchParams }: PageProps<"/accounts">) {
  const user = await requireUser();
  // "?add=debt" (from "Add the loan as a debt") opens the new-asset form with a debt category picked.
  const addDebt = (await searchParams).add === "debt";
  const [accounts, entries, categories, trades, prices] = await Promise.all([
    listAccounts(user.id, true), listEntries(user.id), listCategories(user.id), listTrades(user.id), listPrices(user.id),
  ]);
  const held = holdings(accounts, entries, trades, prices);
  const cur = user.currency;
  const valueOf = (id: number) => held.find((h) => h.account.id === id)?.value ?? 0;

  // Each asset's (and category's) last 6 months for its small chart, coloured by how it performed.
  const today = new Date().toISOString().slice(0, 10);
  // Investments have a return; cash and savings only a balance that rose or fell.
  // A BTC wallet in BTC Standard holds an amount of BTC: its chart and change are how much it holds.
  const isWallet = (a: (typeof accounts)[number]) => user.btcStandard && isInvestment(a) && a.categoryName.trim().toLowerCase() === "btc";
  const trendOf = (members: (typeof accounts)[number][]) => {
    const lists = members.map((a) => accountEntries(a, entries, trades, prices));
    if (members.length > 0 && members.every(isWallet)) return sixMonthTrend(lists, today, true);
    return (members.every((a) => !isInvestment(a)) ? balanceTrend : sixMonthTrend)(lists, today);
  };

  // One group per category with assets, in the categories' own order; archived assets are listed but not summed.
  const active = accounts.filter((a) => !a.archived);
  const archivedCount = accounts.length - active.length;
  const total = active.reduce((s, a) => s + valueOf(a.id), 0);
  // Debts are held as negative values, so the total is already net worth; what is owned and owed are shown apart.
  const owed = active.filter(isDebt).reduce((s, a) => s - valueOf(a.id), 0);
  const debtCount = active.filter(isDebt).length;
  const groups = categories
    .map((category) => {
      const members = accounts.filter((a) => a.categoryId === category.id).sort((x, y) => Number(x.archived) - Number(y.archived));
      const counted = members.filter((a) => !a.archived);
      const sum = counted.reduce((s, a) => s + valueOf(a.id), 0);
      return { category, members, sum, headTrend: trendOf(counted) };
    })
    .filter((g) => g.members.length > 0);

  const counted = held.filter((h) => !h.account.archived);
  const invs = counted.filter((h) => h.investment);
  const invCost = invs.reduce((s, h) => s + h.cost, 0);
  const invPl = invs.reduce((s, h) => s + h.value, 0) - invCost;
  // Value against cost for a set of investments (a BTC wallet in BTC Standard is its own unit, so it has none).
  const onCost = (ids: number[]) => {
    const hs = counted.filter((h) => h.investment && ids.includes(h.account.id) && !isWallet(h.account) && h.cost > 0);
    if (hs.length === 0) return null;
    const cost = hs.reduce((s, h) => s + h.cost, 0);
    const pl = hs.reduce((s, h) => s + h.value, 0) - cost;
    // Profit already taken by selling isn't in it (what was sold has left the cost), so it's shown beside it; an
    // asset sold out entirely still counts here, as it does in the yearly return.
    const realized = counted.filter((h) => h.investment && ids.includes(h.account.id) && !isWallet(h.account)).reduce((s, h) => s + h.realized, 0);
    return { cost, pl, plPct: pl / cost, realized };
  };
  // Average return a year over each investment's whole history, money in and out weighted by when it moved.
  // A transfer counts as a sale at that day's price on one side and a purchase on the other, so it only cancels out
  // when both sides are in the set: otherwise the sender keeps the rise up to the move and the receiver gets what came
  // after. Only shown, then, when every transfer stays within the set (for a single asset, when it has none).
  const yearly = (ids: number[]) => {
    const own = active.filter((a) => isInvestment(a) && !isWallet(a) && ids.includes(a.id));
    const inSet = new Set(own.map((a) => a.id));
    const leaves = trades.some((t) => t.transfer && inSet.has(t.accountId) && !inSet.has(t.transfer.otherAccountId));
    return own.length === 0 || leaves ? null : yearlyReturn(own.map((a) => accountEntries(a, entries, trades, prices)));
  };
  // Every row has the same columns, each a fixed width even when empty, so they line up down the page:
  // name, small chart with its change, return on cost (and a year, where it can be worked out), value.
  type T = ReturnType<typeof trendOf>;
  const Columns = ({ trend, name, cost, perYear }: { trend: T; name: string; cost: ReturnType<typeof onCost>; perYear: ReturnType<typeof yearly> }) => (
    <>
      <div className="hidden w-[15.5rem] shrink-0 justify-end sm:flex">{trend && <TrendCell trend={trend} name={name} currency={cur} />}</div>
      <div className="hidden w-52 shrink-0 items-center justify-end gap-3 text-right md:flex lg:w-[17rem]">
        {cost && (
          <>
            {/* On a wide screen, the result in its two parts, held and sold, when there is something sold to compare. */}
            <span className="hidden w-14 shrink-0 lg:block">
              {Math.abs(cost.realized) >= 0.5 && (
                <ReturnBars held={cost.pl} sold={cost.realized}
                  title={`On what is still held ${signedMoney(cost.pl, cur)}, taken by selling ${signedMoney(cost.realized, cur)}: ${signedMoney(cost.pl + cost.realized, cur)} in all`} />
              )}
            </span>
            <div className="min-w-0">
            <p className={`num text-sm font-semibold ${tone(cost.pl)}`} title={`Value against what the units held cost, ${money(cost.cost, cur)} with fees`}>{signedMoney(cost.pl, cur)} ({pct(cost.plPct)})</p>
            {/* One short line under it: profit taken by selling and the yearly return when there are any, else the cost.
                The words that explain them are in the tooltip, so the row stays two lines like the others. */}
            {Math.abs(cost.realized) >= 0.5 || perYear ? (
              <p className="num whitespace-nowrap text-xs text-ink-3" title={[
                Math.abs(cost.realized) >= 0.5 && `${signedMoney(cost.realized, cur)} taken by selling: profit already locked in, not in the figure above, which is only what is still held.`,
                perYear && `${pct(perYear.rate)} a year over ${perYear.years.toFixed(1)} years: the average return a year since the first money went in, everything sold included, compounded.`,
              ].filter(Boolean).join(" ")}>
                {Math.abs(cost.realized) >= 0.5 && <><span className={`font-semibold ${tone(cost.realized)}`}>{signedCompact(cost.realized, cur)}</span> sold</>}
                {Math.abs(cost.realized) >= 0.5 && perYear && " · "}
                {perYear && <span className={`font-semibold ${tone(perYear.rate)}`}>{pct(perYear.rate)}/yr</span>}
              </p>
            ) : (
              <p className="num text-xs text-ink-3">on cost {compactMoney(cost.cost, cur)}</p>
            )}
            </div>
          </>
        )}
      </div>
    </>
  );
  // On a phone the middle columns are hidden: the change over the period goes under the value instead.
  const PhoneGain = ({ trend }: { trend: T }) =>
    trend && <span className={`font-semibold md:hidden ${tone(trend.gain)}`} title={`Since ${day(trend.since)}`}>{signedMoney(trend.gain, cur)} · </span>;

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
      <SectionTabs section="assets" current="/accounts" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl">Assets</h1>
        <Link href="#new-asset" className="btn btn-quiet">+ Add an asset</Link>
      </div>
      {accounts.length > 0 && (
        <>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-3">
            {debtCount > 0 ? (
              <span>
                Net worth <span className="num font-semibold text-ink">{money(total, cur)}</span>: you own{" "}
                <span className="num font-semibold text-ink">{money(total + owed, cur)}</span> across {active.length - debtCount} {active.length - debtCount === 1 ? "asset" : "assets"} and owe{" "}
                <span className="num font-semibold text-miss-text">{money(owed, cur)}</span> on {debtCount} {debtCount === 1 ? "debt" : "debts"}
              </span>
            ) : (
              <span>Total <span className="num font-semibold text-ink">{money(total, cur)}</span> across {active.length} {active.length === 1 ? "asset" : "assets"}</span>
            )}
            {invs.length > 0 && <span>· investments <span className={`num font-semibold ${tone(invPl)}`}>{signedMoney(invPl, cur)} ({pct(invCost > 0 ? invPl / invCost : null)})</span></span>}
            {archivedCount > 0 && <span>· {archivedCount} archived, not counted</span>}
            <Info label="About the small charts">Each small chart starts on the date at its left, the last 6 months or the day an asset first held anything. The line is the value itself, so money moved or sold shows as a step. Beside it is the change since that date, as a percentage and an amount: green for a gain, red for a loss, with money added or taken out set aside. The next column, and the investments total above, are different: value against what the units still held cost, fees included. Profit already taken by selling isn&apos;t in it, so it is shown under it as sold: the two together are the whole result, and on a wide screen the two small bars beside them show the two parts, held on top and sold below, green to the right for a gain and red to the left for a loss. Next to it, /yr is the average return a year from the first money in to the latest price, compounded, with each amount paid in or taken out counted from its own date. It shows once an investment has been held a year or more. Units moved between your own assets would count as sold by one and bought by the other, so an asset that has moved units in or out has it only on the row of its category, when the other side is in the same category.</Info>
          </p>
          {/* Column names, at the same widths as the columns in each card below (the 1px of the card's border aside), kept in view under the top bar while the cards scroll. */}
          <div aria-hidden className="eyebrow sticky top-[57px] z-10 mb-0 flex items-end gap-3 bg-ground py-2 px-[calc(1rem+1px)] sm:px-[calc(1.5rem+1px)]">
            <div className="min-w-0 flex-1">Asset</div>
            <div className="hidden w-[15.5rem] shrink-0 text-right sm:block">Last 6 months</div>
            <div className="hidden w-52 shrink-0 text-right md:block lg:w-[17rem]">Return on cost</div>
            <div className="w-40 shrink-0 text-right sm:w-44">Value</div>
          </div>
          {groups.map(({ category, members, sum, headTrend }) => (
            <section key={category.id} className="card divide-y divide-line overflow-hidden">
              <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
                <span className="size-3 shrink-0 rounded-full" style={{ background: category.color }} />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-lg">{category.name}</h2>
                  <p className="text-xs text-ink-3">{labelOf(TYPES, category.type)} · {members.length} {members.length === 1 ? "asset" : "assets"}</p>
                </div>
                <Columns trend={headTrend} name={category.name} cost={onCost(members.map((a) => a.id))} perYear={yearly(members.map((a) => a.id))} />
                <div className="w-40 shrink-0 text-right sm:w-44">
                  <p className="num text-lg font-bold">{money(sum, cur)}</p>
                  <p className="num whitespace-nowrap text-xs text-ink-3">
                    <PhoneGain trend={headTrend} />
                    {total > 0 && `${((sum / total) * 100).toFixed(1)}% of total`}
                  </p>
                </div>
              </div>
              <SortableAssets categoryId={category.id} rows={members.map((a) => {
                const latest = held.find((x) => x.account.id === a.id);
                const trend = trendOf([a]);
                return { id: a.id, node: (
                  <Link href={`/accounts/${a.id}`} className={`flex items-center gap-3 px-4 py-3.5 hover:bg-surface-2 sm:px-6 ${a.archived ? "opacity-60" : ""}`}>
                    <div className="min-w-0 flex-1 pl-6">
                      <p className="truncate font-semibold">{a.name}{a.archived && <span className="ml-2 text-xs font-medium text-ink-3">archived</span>}</p>
                      <p className="text-xs text-ink-3">
                        {labelOf(LIQUIDITY, a.liquidity)}
                        {latest?.investment && !isWallet(a) && latest.quantity ? (
                          <span className="num"> · {units(latest.quantity)} units · cost {unitPrice(latest.cost / latest.quantity, cur)} / unit</span>
                        ) : null}
                      </p>
                    </div>
                    <Columns trend={trend} name={a.name} cost={a.archived ? null : onCost([a.id])} perYear={a.archived ? null : yearly([a.id])} />
                    <div className="w-40 shrink-0 text-right sm:w-44">
                      <p className="num font-semibold">{latest ? money(latest.value, cur) : "Nothing recorded yet"}</p>
                      {latest && (
                        <p className="num whitespace-nowrap text-xs text-ink-3">
                          <PhoneGain trend={trend} />
                          {day(latest.lastDate)}
                        </p>
                      )}
                    </div>
                  </Link>
                ) };
              })} />
            </section>
          ))}
        </>
      )}
      <AccountForm categories={categories} initialCategory={addDebt ? (categories.find(isDebt)?.id ?? null) : null} />
      <WhereItGoes here="debt" open={addDebt} />
    </div>
  );
}

