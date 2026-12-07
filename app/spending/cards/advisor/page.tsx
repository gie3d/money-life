import type { Metadata } from "next";
import Link from "next/link";
import SectionTabs from "@/components/SectionTabs";
import { baht, CardPages } from "@/components/CardBits";
import DescribePurchaseForm from "@/components/DescribePurchaseForm";
import { aiEnabled, MAX_INPUT_CHARS } from "@/lib/card-ai";
import { recommend, type Goal, type Purchase } from "@/lib/card-advisor";
import { MERCHANT_GROUPS, PROMOTIONS, PURCHASE_CATEGORIES, type MerchantGroup, type PurchaseCategory } from "@/lib/card-catalog";
import { GOALS, valuationsFor } from "@/lib/card-prefs";
import { bangkokToday, cardLabel, cardWaiver } from "@/lib/cards";
import { getCardPrefs, listCards, listCardSpend } from "@/lib/data";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Which card to use?" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const many = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

export default async function AdvisorPage({ searchParams }: PageProps<"/spending/cards/advisor">) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = bangkokToday();
  const [cards, spends, prefs] = await Promise.all([listCards(user.id), listCardSpend(user.id), getCardPrefs(user.id)]);

  const amount = Math.max(0, Number(one(sp.amount).replace(/,/g, "")) || 0);
  const where = many(sp.where).filter((w): w is MerchantGroup => w in MERCHANT_GROUPS);
  const category = (one(sp.category) in PURCHASE_CATEGORIES ? one(sp.category) : "general") as PurchaseCategory;
  const installment = one(sp.installment) === "1";
  const goal = (one(sp.goal) in GOALS ? one(sp.goal) : prefs.goal) as Goal;
  const valuations = valuationsFor(prefs);
  // What the AI understood, shown so a misread is easy to spot and fix in the form.
  const read = one(sp.read).slice(0, 120);
  const showAi = aiEnabled() && prefs.aiPerDay > 0;

  // Only cards in use that the catalog knows can be scored.
  const usable = cards.filter((c) => c.status !== "closed").flatMap((c) => {
    const w = cardWaiver(c, spends, today);
    return w ? [{ card: c, w }] : [];
  });
  const unknown = cards.filter((c) => c.status !== "closed" && !c.productId).length;
  const purchase: Purchase = { amount, where, category, installment, date: today };
  const results = amount > 0
    ? recommend(purchase, usable.map(({ card, w }) => ({
        id: String(card.id),
        label: cardLabel(card),
        product: w.product,
        // What you entered wins over the catalog (banks change fees), unless it's shown in another currency than baht.
        feeAmount: user.currency === "THB" && card.feeAmount !== null ? card.feeAmount : w.product.annualFee.amount,
        waiver: w.progress,
        waiverDeadline: w.window?.deadline ?? null,
      })), PROMOTIONS, goal, valuations)
    : [];

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <SectionTabs section="spending" current="/spending/cards" />
      <div className="space-y-3">
        <div>
          <h1 className="text-3xl">Which card to use?</h1>
          <p className="mt-1 text-sm text-ink-3">For one purchase: points and what they&apos;re worth, bank promotions, shop discounts, and whether it finishes a fee waiver.</p>
        </div>
        <CardPages current="/spending/cards/advisor" />
      </div>

      {usable.length === 0 ? (
        <p className="card p-5 text-sm text-ink-2 sm:p-6">
          None of your cards is linked to the card catalog yet. Edit a card on <Link href="/spending/cards" className="text-brand hover:underline">Credit cards</Link> and pick it from &ldquo;Card in the catalog&rdquo;.
        </p>
      ) : (
        <>
        {showAi && <DescribePurchaseForm goal={goal} maxLength={MAX_INPUT_CHARS} />}
        {read && <p className="-mb-2 text-sm text-ink-2">Read as: <span className="font-semibold">{read}</span>. Check the fields below.</p>}
        <form method="get" className="card space-y-4 p-5 sm:p-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block space-y-1.5">
              <span className="eyebrow">Amount (฿)</span>
              <input name="amount" type="number" min={1} step="0.01" inputMode="decimal" required defaultValue={amount || ""} className="field num" />
            </label>
            <label className="block space-y-1.5">
              <span className="eyebrow">What</span>
              <select name="category" defaultValue={category} className="field">
                {Object.entries(PURCHASE_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="eyebrow">Goal</span>
              <select name="goal" defaultValue={goal} className="field">
                {Object.entries(GOALS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
          <fieldset>
            <legend className="eyebrow mb-2">Where (tick all that apply)</legend>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(MERCHANT_GROUPS).map(([k, v]) => (
                <label key={k} title={v} className="flex cursor-pointer items-center gap-2 rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold text-ink-2 has-[:checked]:bg-ink has-[:checked]:text-surface">
                  <input type="checkbox" name="where" value={k} defaultChecked={where.includes(k as MerchantGroup)} className="sr-only" />
                  {v.split(" (")[0]}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="installment" value="1" defaultChecked={installment} className="size-4" />
            Paying with a 0% installment plan
          </label>
          <button className="btn">Compare my cards</button>
          {unknown > 0 && <p className="text-xs text-ink-3">{unknown} card{unknown === 1 ? " isn't" : "s aren't"} in the catalog and can&apos;t be compared.</p>}
        </form>
        </>
      )}

      {results.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg">For {baht(amount)}</h2>
          {results.map((r, i) => (
            <article key={r.cardId} className={`card space-y-2 p-5 ${i === 0 ? "ring-2 ring-brand" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {i === 0 && <p className="eyebrow text-brand">Best choice</p>}
                  <h3 className="font-bold">{r.label}</h3>
                </div>
                <p className="shrink-0 text-right">
                  <span className="num text-lg font-bold">≈ {baht(r.total)}</span>
                  <span className="block text-xs text-ink-3">value back</span>
                </p>
              </div>
              {r.lines.length > 0 ? (
                <ul className="space-y-1 text-sm">
                  {r.lines.map((l) => (
                    <li key={l.label} className="flex justify-between gap-3">
                      <span>{l.label}{l.detail && <span className="text-ink-3"> · {l.detail}</span>}</span>
                      <span className="num shrink-0 font-semibold">{baht(l.value)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-3">Nothing of value for this goal.</p>
              )}
              {r.waiverNote && <p className="text-sm text-ink-2">{r.waiverNote}</p>}
              {(r.conditions.length > 0 || r.info.length > 0) && (
                <details className="text-sm" open={i === 0}>
                  <summary className="cursor-pointer text-ink-2">Conditions &amp; notes</summary>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-3">
                    {r.conditions.map((c) => <li key={c}>{c}</li>)}
                    {r.info.map((c) => <li key={c}>Also on offer: {c}</li>)}
                  </ul>
                </details>
              )}
            </article>
          ))}
          <p className="text-xs text-ink-3">
            Points are valued at: ROP mile ฿{valuations.rop_mile}, AirAsia point ฿{valuations.airasia_point}, FlyerBonus point ฿{valuations.flyerbonus_point}{" "}
            (<Link href="/spending/cards/market#settings" className="underline">change</Link>). Bonus caps assume nothing was used this cycle. A fee waiver counts
            only when this purchase finishes it, from the spend you&apos;ve logged on the card. Check a promotion&apos;s terms before paying.
          </p>
        </section>
      )}
    </div>
  );
}
