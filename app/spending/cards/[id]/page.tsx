import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import Breadcrumb from "@/components/Breadcrumb";
import CardSpendForm from "@/components/CardSpendForm";
import ConfirmDelete from "@/components/ConfirmDelete";
import SectionTabs from "@/components/SectionTabs";
import { baht, Confidence, WaiverBar } from "@/components/CardBits";
import { deleteCardSpend } from "@/app/actions/cards";
import { CURRENCIES, MERCHANT_GROUPS } from "@/lib/card-catalog";
import { describeWaiver } from "@/lib/card-waiver";
import { bangkokToday, cardLabel, cardWaiver } from "@/lib/cards";
import { listCards, listCardSpend } from "@/lib/data";
import { day } from "@/lib/format";
import { requireUser } from "@/lib/session";

async function load(params: PageProps<"/spending/cards/[id]">["params"]) {
  const user = await requireUser();
  const id = Number((await params).id) || 0;
  const card = (await listCards(user.id)).find((c) => c.id === id);
  return { user, card };
}

export async function generateMetadata({ params }: PageProps<"/spending/cards/[id]">) {
  const { card } = await load(params);
  return { title: card ? cardLabel(card) : "Card" };
}

const GROUPS = Object.entries(MERCHANT_GROUPS).map(([value, label]) => ({ value, label: label.split(" (")[0] }));
const groupName = (g: string) => GROUPS.find((x) => x.value === g)?.label ?? g;

export default async function CardPage({ params }: PageProps<"/spending/cards/[id]">) {
  const { user, card } = await load(params);
  if (!card) notFound();
  const today = bangkokToday();
  const spends = await listCardSpend(user.id, card.id);
  const w = cardWaiver(card, spends, today);
  const product = w?.product;

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <SectionTabs section="spending" current="/spending/cards" />
      <Breadcrumb items={[{ label: "Credit cards", href: "/spending/cards" }, { label: cardLabel(card) }]} />
      <div>
        <p className="eyebrow">{card.bank}</p>
        <h1 className="text-3xl">{card.name}{card.last4 && <span className="num ml-2 text-lg text-ink-3">··{card.last4}</span>}</h1>
        {product && <p className="mt-1 text-sm text-ink-3">{product.name} in the card catalog, last checked {day(product.lastVerified)}.</p>}
      </div>

      {!product ? (
        <section className="card p-5 text-sm text-ink-2 sm:p-6">
          This card isn&apos;t linked to the card catalog. Edit it on the Credit cards page and pick it from &ldquo;Card in the catalog&rdquo; to
          track its fee waiver and use it in the card advisor. Cards the catalog doesn&apos;t have keep working as before.
        </section>
      ) : (
        <>
          <section className="card space-y-3 p-5 sm:p-6">
            <h2 className="text-lg">Yearly fee</h2>
            <p className="text-sm">
              {product.annualFee.amount > 0 ? baht(product.annualFee.amount) : "No fee"}
              {product.annualFee.amount > 0 && (product.annualFee.vatIncluded ? " incl. VAT" : " (VAT may be added)")}
              {product.annualFee.firstYearFree && ", first year free"}
              <Confidence value={product.annualFee.confidence} />
            </p>
            <p className="text-sm">
              {describeWaiver(product.waiver) ?? "The catalog knows no way to waive it."}
              <Confidence value={product.waiver.confidence} />
            </p>
            {product.waiver.note && <p className="text-xs text-ink-3">{product.waiver.note}</p>}
            {w.progress && w.window ? (
              <>
                <WaiverBar progress={w.progress} deadline={w.window.deadline} />
                <p className="text-xs text-ink-3">Counted from spend logged {day(w.window.start)} up to the fee on {day(w.window.deadline)}.</p>
              </>
            ) : !card.feeDate && product.waiver.type !== "none" && product.waiver.type !== "free_for_life" ? (
              <p className="text-xs text-ink-3">Add the day the fee is charged (edit the card) to follow the waiver.</p>
            ) : null}
          </section>

          {w.progress && (
            <section className="card space-y-4 p-5 sm:p-6">
              <div>
                <h2 className="text-lg">Log spend</h2>
                <p className="text-xs text-ink-3">
                  Only to follow the fee waiver: this isn&apos;t everyday spending and doesn&apos;t count toward it. One entry can be a &ldquo;total so far&rdquo; from the statement.
                </p>
              </div>
              <CardSpendForm cardId={card.id} today={today} groups={GROUPS} />
              {spends.length > 0 && (
                <ul className="divide-y divide-line text-sm">
                  {spends.map((s) => (
                    <li key={s.id} className="flex items-center gap-3 py-2">
                      <span className="num w-28 shrink-0 text-ink-3">{day(s.spentOn)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="num font-semibold">{baht(s.amount)}</span>
                        {s.transactions > 1 && <span className="text-ink-3"> · {s.transactions} purchases</span>}
                        {s.merchantGroup && <span className="text-ink-3"> · {groupName(s.merchantGroup)}</span>}
                        {s.note && <span className="block text-xs text-ink-3">{s.note}</span>}
                      </span>
                      <ConfirmDelete action={deleteCardSpend.bind(null, s.id)} title="Delete this entry?" message={`${baht(s.amount)} on ${day(s.spentOn)} will no longer count toward the waiver.`}
                        triggerLabel="Delete entry" triggerClassName="grid size-8 place-items-center rounded-full text-ink-3 hover:bg-surface-2">
                        ×
                      </ConfirmDelete>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section className="card space-y-3 p-5 sm:p-6">
            <h2 className="text-lg">Earning</h2>
            <dl className="space-y-2 text-sm">
              <Row label="Base">
                {product.earn.base.points} {CURRENCIES[product.rewardCurrency]}{product.earn.base.points === 1 ? "" : "s"} per {baht(product.earn.base.spendPer)}
                <Confidence value={product.earn.base.confidence} />
              </Row>
              {product.earn.bonuses.map((b) => (
                <Row key={b.label} label="Bonus">
                  {b.label}
                  {b.validTo && <span className="text-ink-3"> · until {day(b.validTo)}</span>}
                  <Confidence value={b.confidence} />
                </Row>
              ))}
              {product.merchantDiscounts.map((d) => (
                <Row key={d.label} label="Discount">{d.label}<Confidence value={d.confidence} /></Row>
              ))}
              {product.redemptions.map((r, i) => (
                <Row key={i} label={i === 0 ? "Redeem" : ""}>
                  {r.points.toLocaleString("en-US")} → {r.get.toLocaleString("en-US")} {CURRENCIES[r.to]}
                  {r.label && <span className="text-ink-3"> · {r.label}</span>}
                  {r.validFrom && <span className="text-ink-3"> · from {day(r.validFrom)}</span>}
                  {r.validTo && <span className="text-ink-3"> · until {day(r.validTo)}</span>}
                  <Confidence value={r.confidence} />
                </Row>
              ))}
            </dl>
            {product.earn.exclusions.length > 0 && (
              <details className="text-sm">
                <summary className="cursor-pointer text-ink-2">Doesn&apos;t earn on ({product.earn.exclusions.length})</summary>
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-ink-3">{product.earn.exclusions.map((x) => <li key={x}>{x}</li>)}</ul>
              </details>
            )}
          </section>

          {(product.notes.length > 0 || product.sources.length > 0) && (
            <section className="card space-y-3 p-5 text-sm sm:p-6">
              <h2 className="text-lg">Notes &amp; sources</h2>
              {product.notes.length > 0 && <ul className="list-disc space-y-1 pl-5 text-ink-2">{product.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
              <ul className="space-y-1">
                {product.sources.map((s) => (
                  <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer noopener" className="text-brand hover:underline">{s.title}</a></li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_1fr] gap-2">
      <dt className="text-ink-3">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}
