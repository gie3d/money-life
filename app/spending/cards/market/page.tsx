import type { Metadata } from "next";
import Link from "next/link";
import CardPrefsForm from "@/components/CardPrefsForm";
import SectionTabs from "@/components/SectionTabs";
import { baht, CardPages, Confidence } from "@/components/CardBits";
import { CATALOG } from "@/lib/card-catalog";
import { compareMarket, SPEND_BUCKETS } from "@/lib/card-market";
import { ADJUSTABLE_VALUATIONS, averageMonths, GOALS, OFF_CARD, spendProfile, valuationsFor } from "@/lib/card-prefs";
import { bangkokToday, cardLabel, cardWaiver } from "@/lib/cards";
import { getCardPrefs, listCards, listMonthlyIncome, listMonthlySpending, listSpendingCategories } from "@/lib/data";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Worth another card?" };

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${baht(Math.abs(n))}`;

/** Kinds of spend that are rarely an everyday category, asked as monthly amounts of their own. */
const EXTRA_KEYS = ["overseas_fx", "thai_airways", "airasia"];

export default async function MarketPage() {
  const user = await requireUser();
  const today = bangkokToday();
  const [cards, prefs, categories, rows, income] = await Promise.all([
    listCards(user.id), getCardPrefs(user.id), listSpendingCategories(user.id), listMonthlySpending(user.id), listMonthlyIncome(user.id),
  ]);

  const held = cards.filter((c) => c.status !== "closed").flatMap((c) => {
    const w = cardWaiver(c, [], today);
    return w ? [{ id: String(c.id), label: cardLabel(c), product: w.product }] : [];
  });
  const heldIds = new Set(held.map((h) => h.product.id));
  const candidates = CATALOG.filter((p) => !heldIds.has(p.id));

  const active = categories.filter((c) => !c.archived);
  const months = averageMonths(rows, today.slice(0, 7));
  const { profile, averages } = spendProfile(active, rows, months, prefs);
  const incomeMonths = averageMonths(income, today.slice(0, 7));
  const monthlyIncome = incomeMonths.length
    ? income.filter((i) => incomeMonths.includes(i.month)).reduce((s, i) => s + i.amount, 0) / incomeMonths.length
    : undefined;

  // The catalog is in baht: amounts shown in BTC (or another currency) would be compared as if they were baht.
  const notBaht = user.currency !== "THB";
  const hasProfile = Object.values(profile).some((v) => v > 0);
  const results = hasProfile && !notBaht
    ? compareMarket({ held, candidates, profile, goal: prefs.goal, valuations: valuationsFor(prefs), monthlyIncome, today })
    : [];
  const valuations = valuationsFor(prefs);

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <SectionTabs section="spending" current="/spending/cards" />
      <div className="space-y-3">
        <div>
          <h1 className="text-3xl">Worth another card?</h1>
          <p className="mt-1 text-sm text-ink-3">
            A year of your spend, valued on the {held.length} catalog card{held.length === 1 ? "" : "s"} you hold and on each of the {candidates.length} you don&apos;t.
            A new card only gets credit for the spend where it beats your best current card.
          </p>
        </div>
        <CardPages current="/spending/cards/market" />
      </div>

      {notBaht && (
        <p className="rounded-xl bg-miss-soft px-3 py-2 text-sm font-medium text-miss-text">
          The card catalog is in baht and your amounts are shown in {user.currency}{user.btcStandard ? " (BTC Standard is on; turn it off in Settings)" : ""}, so there&apos;s nothing to compare.
        </p>
      )}

      <CardPrefsForm
        categories={active.map((c) => ({
          id: c.id, name: c.name, average: baht(averages.get(c.id) ?? 0), bucket: prefs.categoryBuckets[String(c.id)] ?? "general",
        }))}
        buckets={[...SPEND_BUCKETS.map(({ key, label }) => ({ key, label })), { key: OFF_CARD, label: "Not on a card" }]}
        extras={SPEND_BUCKETS.filter((b) => EXTRA_KEYS.includes(b.key)).map((b) => ({ key: b.key, label: b.label, amount: prefs.extraSpend[b.key] ?? 0 }))}
        goals={Object.entries(GOALS).map(([key, label]) => ({ key, label }))}
        goal={prefs.goal}
        aiPerDay={prefs.aiPerDay}
        valuations={Object.entries(ADJUSTABLE_VALUATIONS).map(([key, v]) => ({ key, label: v.label, hint: v.hint, value: valuations[key as keyof typeof ADJUSTABLE_VALUATIONS] }))}
      />
      {months.length > 0 && (
        <p className="-mt-2 text-xs text-ink-3">Averages over {months.length === 1 ? "the month" : `the ${months.length} months`} before this one with spending recorded{monthlyIncome !== undefined ? "; income likewise, to check each card's minimum" : ""}.</p>
      )}

      {results.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg">Per year</h2>
          {results.map((r) => (
            <article key={r.product.id} className="card space-y-2 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="eyebrow">{r.product.issuer}</p>
                  <h3 className="font-bold">{r.product.name}</h3>
                </div>
                <p className="shrink-0 text-right">
                  <span className={`num text-lg font-bold ${r.netOngoing > 0 ? "text-go-text" : "text-ink-3"}`}>{signed(r.netOngoing)}</span>
                  <span className="block text-xs text-ink-3">net a year</span>
                </p>
              </div>
              {r.wins.length > 0 ? (
                <ul className="space-y-1 text-sm">
                  {r.wins.map((w) => (
                    <li key={w.key} className="flex justify-between gap-3">
                      <span>{w.label} <span className="text-ink-3">· {baht(w.candidateValue)} vs {baht(w.heldValue)}{w.heldBest ? ` on ${w.heldBest}` : ""}</span></span>
                      <span className="num shrink-0 font-semibold">{signed(w.candidateValue - w.heldValue)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-3">Your cards already do better on all of your spend.</p>
              )}
              <p className="text-sm text-ink-2">
                {r.annualFee ? <>Yearly fee {baht(r.annualFee)}: {r.feeNote}.</> : <>{r.feeNote}.</>}
                {r.product.annualFee.firstYearFree && r.annualFee > 0 && !r.feeWaived && <> First year free, so year one is {signed(r.netFirstYear)}.</>}
              </p>
              {r.eligible === false && (
                <p className="rounded-xl bg-miss-soft px-3 py-2 text-sm text-miss-text">Needs an income of {baht(r.product.minIncomeMonthly!)} a month; your recorded income is lower.</p>
              )}
              <details className="text-sm">
                <summary className="cursor-pointer text-ink-2">Details &amp; sources</summary>
                <div className="mt-2 space-y-2 text-ink-3">
                  <p>
                    Earns {r.product.earn.base.points} {r.product.rewardCurrency === "thb" ? "baht" : `point${r.product.earn.base.points === 1 ? "" : "s"}`} per {baht(r.product.earn.base.spendPer)}
                    <Confidence value={r.product.earn.base.confidence} />
                    {r.product.minIncomeMonthly && <> · minimum income {baht(r.product.minIncomeMonthly)} a month</>}
                  </p>
                  {r.product.notes.length > 0 && <ul className="list-disc space-y-1 pl-5">{r.product.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
                  <p>
                    Sources:{" "}
                    {r.product.sources.map((s, i) => (
                      <span key={s.url}>{i > 0 && ", "}<a href={s.url} target="_blank" rel="noreferrer noopener" className="underline">{s.title}</a></span>
                    ))}{" "}
                    (checked {r.product.lastVerified})
                  </p>
                </div>
              </details>
            </article>
          ))}
          <p className="text-xs text-ink-3">
            Leaves out welcome bonuses and short-term promotions, and moves whole kinds of spend to the new card. A bonus cap shared by several kinds of spend is
            applied to each separately, so those cards can look a little better than they are. Moving spend away can cost a current card its fee waiver: see{" "}
            <Link href="/spending/cards" className="underline">My cards</Link>.
          </p>
        </section>
      )}
      {!hasProfile && !notBaht && <p className="text-sm text-ink-3">Record some everyday spending, or add monthly amounts above, to see the comparison.</p>}
    </div>
  );
}
