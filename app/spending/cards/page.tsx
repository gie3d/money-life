import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import SectionTabs from "@/components/SectionTabs";
import CardForm, { EditCardButton } from "@/components/CardForm";
import { CardPages, productOptions, WaiverBar } from "@/components/CardBits";
import ConfirmDelete from "@/components/ConfirmDelete";
import { deleteCard, markCardPaid } from "@/app/actions/cards";
import { AUTOPAY, bangkokToday, cardLabel, cardWaiver, daysUntil, expired, nextFee, nextPayment, ordinal, STATUS, upcoming, type CardEvent, type CardWaiver } from "@/lib/cards";
import { listAccounts, listCards, listCardSpend, listCategories } from "@/lib/data";
import { day, money } from "@/lib/format";
import { sortByCategory } from "@/lib/group";
import { requireUser } from "@/lib/session";
import { isDebt, type CreditCard } from "@/lib/types";

export const metadata: Metadata = { title: "Credit cards" };

const inDays = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

const EVENT_TEXT: Record<CardEvent["kind"], string> = { payment: "Payment due", fee: "Yearly fee", expiry: "Card expires" };

export default async function CreditCardsPage() {
  const user = await requireUser();
  const [cards, accounts, categories, spends] = await Promise.all([listCards(user.id), listAccounts(user.id), listCategories(user.id), listCardSpend(user.id)]);
  const cur = user.currency;
  const today = bangkokToday();
  const waivers = new Map(cards.map((c) => [c.id, cardWaiver(c, spends, today)]));
  const banks = [...new Set(cards.map((c) => c.bank))];
  const payFrom = sortByCategory(accounts, (a) => a.categoryId, categories)
    .map((a) => ({ id: a.id, name: a.name, categoryId: a.categoryId, category: a.categoryName, debt: isDebt(a) }));
  const nameOf = (id: number | null) => accounts.find((a) => a.id === id)?.name;

  const open = cards.filter((c) => c.status !== "closed");
  const totalLimit = open.reduce((s, c) => s + (c.creditLimit ?? 0), 0);
  const totalFees = open.reduce((s, c) => s + (c.feeAmount ?? 0), 0);
  const soon = upcoming(cards, today);
  const formProps = { currency: cur, banks, accounts: payFrom, products: productOptions() };

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
      <SectionTabs section="spending" current="/spending/cards" />
      <div className="space-y-3">
        <div>
          <h1 className="text-3xl">Credit cards</h1>
          <p className="mt-1 text-sm text-ink-3">Your cards for reference: when each is due, when it was last paid, and what it takes to skip the yearly fee.</p>
        </div>
        <CardPages current="/spending/cards" />
      </div>

      {cards.length > 0 && (
        <>
          <section className="card flex flex-wrap items-end gap-x-8 gap-y-4 p-5 sm:p-6">
            <Figure label="Cards in use" value={String(open.length)} />
            {totalLimit > 0 && <Figure label="Total credit limit" value={money(totalLimit, cur)} />}
            {totalFees > 0 && <Figure label="Yearly fees if not waived" value={money(totalFees, cur)} />}
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="text-lg">Coming up</h2>
            <p className="text-xs text-ink-3">Unpaid payments in the next 14 days; yearly fees and expiring cards in the next 60, so there&apos;s time to act.</p>
            {soon.length === 0 ? (
              <p className="mt-2 text-sm text-ink-3">Nothing coming up.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {soon.map((e) => {
                  const n = daysUntil(today, e.date);
                  const urgent = e.kind === "payment" ? n <= 3 : n <= 14;
                  const w = e.kind === "fee" ? waivers.get(e.card.id) : null;
                  return (
                    <li key={`${e.card.id}-${e.kind}`} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2.5 text-sm">
                      <span className="num w-28 shrink-0 text-ink-3">{day(e.date)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="font-semibold">{EVENT_TEXT[e.kind]}</span>
                        <span className="text-ink-3"> · {cardLabel(e.card)}</span>
                        {w?.progress && w.window ? (
                          <span className="mt-1 block max-w-xs"><WaiverBar progress={w.progress} deadline={w.window.deadline} compact /></span>
                        ) : e.kind === "fee" && e.card.feeWaiver && <span className="block text-xs text-ink-3">Waived if: {e.card.feeWaiver}</span>}
                      </span>
                      {e.kind === "fee" && e.card.feeAmount !== null && <span className="num font-semibold">{money(e.card.feeAmount, cur)}</span>}
                      <span className={`num text-xs font-semibold ${urgent ? "text-miss-text" : "text-ink-3"}`}>{inDays(n)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            {cards.map((c) => (
              <CardTile key={c.id} card={c} waiver={waivers.get(c.id) ?? null} today={today} currency={cur} from={nameOf(c.accountId)}
                actions={
                  <div className="flex shrink-0">
                    <EditCardButton card={c} {...formProps} />
                    <ConfirmDelete
                      action={deleteCard.bind(null, c.id)}
                      title="Delete this card?"
                      message={`${cardLabel(c)} will be removed from the list.`}
                      triggerLabel={`Delete ${c.bank} ${c.name}`}
                      triggerClassName="grid size-8 place-items-center rounded-full text-ink-3 hover:bg-surface-2"
                    >
                      ×
                    </ConfirmDelete>
                  </div>
                }
              />
            ))}
          </div>
        </>
      )}

      <CardForm {...formProps} />
    </div>
  );
}

function CardTile({ card: c, waiver, today, currency, from, actions }: { card: CreditCard; waiver: CardWaiver | null; today: string; currency: string; from?: string; actions: ReactNode }) {
  const closed = c.status === "closed";
  const pay = closed ? null : nextPayment(c, today);
  const fee = closed ? null : nextFee(c, today);
  const status = STATUS.find((s) => s.id === c.status);
  const how = [AUTOPAY.find((a) => a.id === c.autopay)?.label, c.accountId !== null ? `from ${from ?? "a removed asset"}` : null].filter(Boolean).join(" ");

  return (
    <section className={`card space-y-3 p-5 ${closed ? "opacity-60" : ""}`}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="eyebrow">{c.bank}</p>
          <h3 className="text-lg font-bold">
            <Link href={`/spending/cards/${c.id}`} className="hover:underline">{c.name}</Link>
            {c.last4 && <span className="num ml-2 text-sm font-normal text-ink-3">··{c.last4}</span>}
          </h3>
          {waiver && waiver.product.name !== c.name && <p className="text-xs text-ink-3">{waiver.product.name}</p>}
          {c.status !== "active" && (
            <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${closed ? "bg-surface-2 text-ink-3" : "bg-miss-soft text-miss-text"}`}>{status?.label}</span>
          )}
        </div>
        {actions}
      </div>

      <dl className="space-y-2 text-sm">
        {!closed && (
          <Row label="Next payment">
            {pay ? (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="num font-semibold">{day(pay.date)}</span>
                {pay.paid ? (
                  <span className="rounded-full bg-go-soft px-2 py-0.5 text-xs font-semibold text-go-text">Paid</span>
                ) : (
                  <>
                    <span className={`text-xs ${daysUntil(today, pay.date) <= 3 ? "font-semibold text-miss-text" : "text-ink-3"}`}>{inDays(daysUntil(today, pay.date))}</span>
                    <form action={markCardPaid.bind(null, c.id, today)}>
                      <button className="rounded-full px-2 py-0.5 text-xs font-semibold text-brand hover:bg-brand-soft">Paid today</button>
                    </form>
                  </>
                )}
              </div>
            ) : (
              <span className="text-ink-3">Add a due day to see it</span>
            )}
          </Row>
        )}
        {(c.statementDay !== null || c.dueDay !== null) && (
          <Row label="Each month">
            {[c.statementDay !== null ? `statement on the ${ordinal(c.statementDay)}` : null, c.dueDay !== null ? `due on the ${ordinal(c.dueDay)}` : null].filter(Boolean).join(", ")}
          </Row>
        )}
        <Row label="Last paid"><span className="num">{c.lastPaid ? day(c.lastPaid) : "—"}</span></Row>
        <Row label="Paid by">{how}</Row>
        {c.creditLimit !== null && <Row label="Credit limit"><span className="num">{money(c.creditLimit, currency)}</span></Row>}
        {(c.feeAmount !== null || c.feeDate !== null || c.feeWaiver) && (
          <Row label="Yearly fee">
            <span className="num">
              {c.feeAmount !== null ? money(c.feeAmount, currency) : "Amount not set"}
              {fee && <span className="text-ink-3"> · next {day(fee)}</span>}
            </span>
            {waiver?.progress && waiver.window ? (
              <span className="mt-1 block"><WaiverBar progress={waiver.progress} deadline={waiver.window.deadline} compact /></span>
            ) : c.feeWaiver && <span className="mt-0.5 block whitespace-pre-line text-xs text-ink-3">Waived if: {c.feeWaiver}</span>}
          </Row>
        )}
        {c.pointsBalance !== null && <Row label="Points"><span className="num">{c.pointsBalance.toLocaleString("en-US")}</span></Row>}
        {c.expires && (
          <Row label="Expires">
            <span className={`num ${expired(c, today) && !closed ? "font-semibold text-miss-text" : ""}`}>
              {c.expires.slice(5)}/{c.expires.slice(2, 4)}{expired(c, today) && !closed ? " · expired" : ""}
            </span>
          </Row>
        )}
      </dl>
      {c.note && <p className="whitespace-pre-line border-l-2 border-line pl-3 text-sm text-ink-2">{c.note}</p>}
      <Link href={`/spending/cards/${c.id}`} className="inline-block text-xs font-semibold text-brand hover:underline">
        {waiver?.progress ? "Log spend toward the waiver →" : waiver ? "Earn rules & details →" : "Details →"}
      </Link>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-2">
      <dt className="text-ink-3">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="eyebrow">{label}</p>
      <p className="num text-2xl font-bold">{value}</p>
    </div>
  );
}
