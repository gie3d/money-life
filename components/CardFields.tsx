import type { ReactNode } from "react";
import DatePicker from "./DatePicker";
import NumberInput from "./NumberInput";
import type { PayFrom } from "./BillFields";
import { AUTOPAY, STATUS } from "@/lib/cards";
import { plainNumber } from "@/lib/format";
import { groupBy } from "@/lib/group";
import type { CreditCard } from "@/lib/types";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="mb-2 text-sm font-bold">{title}</legend>
      {children}
    </fieldset>
  );
}

/** A card from the catalog, as the form offers it. Amounts are in baht. */
export type ProductOption = { id: string; issuer: string; name: string; fee: number; waiver: string | null };

/** Picking a catalog card fills in what the catalog knows, but never over something already typed. */
function fillFromProduct(select: HTMLSelectElement, products: ProductOption[]) {
  const product = products.find((p) => p.id === select.value);
  const form = select.form;
  if (!product || !form) return;
  const set = (name: string, value: string) => {
    const el = form.elements.namedItem(name);
    if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.value.trim() === "") el.value = value;
  };
  set("bank", product.issuer);
  set("name", product.name);
  if (product.fee > 0) set("fee_amount", String(product.fee));
  if (product.waiver) set("fee_waiver", product.waiver);
}

/** The inputs of a credit card, blank for a new one or filled from `card` when editing. */
export default function CardFields({ currency, card, banks, accounts, products }: { currency: string; card?: CreditCard; banks: string[]; accounts: PayFrom[]; products: ProductOption[] }) {
  return (
    <div className="space-y-5">
      <Section title="The card">
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="eyebrow">Card in the catalog (optional)</span>
          <select name="product_id" defaultValue={card?.productId ?? ""} onChange={(e) => fillFromProduct(e.currentTarget, products)} className="field">
            <option value="">Not in the list</option>
            {groupBy(products, (p) => p.issuer).map(({ key, items }) => (
              <optgroup key={key} label={key}>
                {items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </optgroup>
            ))}
          </select>
          <p className="text-xs text-ink-3">Picking one fills in the empty fields below and turns on fee-waiver tracking and the card advisor. What you type still wins.</p>
        </label>
        <label className="block space-y-1.5">
          <span className="eyebrow">Bank</span>
          <input name="bank" required list="card-banks" defaultValue={card?.bank} placeholder="e.g. KBank" className="field" />
          <datalist id="card-banks">{banks.map((b) => <option key={b} value={b} />)}</datalist>
        </label>
        <label className="block space-y-1.5">
          <span className="eyebrow">Card name</span>
          <input name="name" required defaultValue={card?.name} placeholder="e.g. Platinum, the blue one" className="field" />
        </label>
        <label className="block space-y-1.5">
          <span className="eyebrow">Last 4 digits (optional)</span>
          <input name="last4" inputMode="numeric" maxLength={4} pattern="[0-9]{4}" defaultValue={card?.last4 ?? ""} placeholder="1234" className="field num" />
          <p className="text-xs text-ink-3">Only to tell cards apart. Never type the full number.</p>
        </label>
        <label className="block space-y-1.5">
          <span className="eyebrow">Expires (optional)</span>
          <input name="expires" type="month" defaultValue={card?.expires ?? ""} className="field num" />
        </label>
        <label className="block space-y-1.5">
          <span className="eyebrow">Credit limit ({currency}, optional)</span>
          <NumberInput name="credit_limit" placeholder="0" defaultValue={card?.creditLimit != null ? plainNumber(card.creditLimit) : ""} className="field" />
        </label>
        <label className="block space-y-1.5">
          <span className="eyebrow">Points balance (optional)</span>
          <input name="points_balance" inputMode="numeric" defaultValue={card?.pointsBalance ?? ""} placeholder="e.g. 12500" className="field num" />
        </label>
        <label className="block space-y-1.5">
          <span className="eyebrow">Status</span>
          <select name="status" defaultValue={card?.status ?? "active"} className="field">
            {STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
      </Section>

      <Section title="Paying it">
        <label className="block space-y-1.5">
          <span className="eyebrow">Statement day (optional)</span>
          <input name="statement_day" type="number" min={1} max={31} defaultValue={card?.statementDay ?? ""} placeholder="e.g. 25" className="field num" />
          <p className="text-xs text-ink-3">The day of the month the bill is made.</p>
        </label>
        <label className="block space-y-1.5">
          <span className="eyebrow">Due day</span>
          <input name="due_day" type="number" min={1} max={31} defaultValue={card?.dueDay ?? ""} placeholder="e.g. 15" className="field num" />
          <p className="text-xs text-ink-3">The day of the month payment is due.</p>
        </label>
        <div className="block space-y-1.5">
          <span className="eyebrow">Last payment (optional)</span>
          <DatePicker name="last_paid" label="Last payment" defaultValue={card?.lastPaid ?? undefined} optional placeholder="Not set" />
        </div>
        <label className="block space-y-1.5">
          <span className="eyebrow">How it&apos;s paid</span>
          <select name="autopay" defaultValue={card?.autopay ?? "manual"} className="field">
            {AUTOPAY.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="eyebrow">Paid from (optional)</span>
          <select name="account" defaultValue={card?.accountId != null ? String(card.accountId) : ""} className="field">
            <option value="">Not set</option>
            {groupBy(accounts.filter((a) => !a.debt), (a) => a.categoryId).map(({ key, items }) => (
              <optgroup key={key} label={items[0].category}>
                {items.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="eyebrow">What&apos;s owed on it (optional)</span>
          <select name="debt_account" defaultValue={card?.debtAccountId != null ? String(card.debtAccountId) : ""} className="field">
            <option value="">Not tracked</option>
            {accounts.filter((a) => a.debt).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <span className="block text-xs text-ink-3">
            The debt on Assets that holds this card&apos;s balance. Home then shows the payment with what you owe.
            {!accounts.some((a) => a.debt) && " Add one on Assets, in a debt category, to pick it here."}
          </span>
        </label>
      </Section>

      <Section title="Yearly fee">
        <label className="block space-y-1.5">
          <span className="eyebrow">Fee ({currency}, optional)</span>
          <NumberInput name="fee_amount" placeholder="0" defaultValue={card?.feeAmount != null ? plainNumber(card.feeAmount) : ""} className="field" />
        </label>
        <div className="block space-y-1.5">
          <span className="eyebrow">Charged on (optional)</span>
          <DatePicker name="fee_date" label="Yearly fee date" defaultValue={card?.feeDate ?? undefined} optional placeholder="Not set" />
          <p className="text-xs text-ink-3">Any year&apos;s date works; it comes back every year.</p>
        </div>
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="eyebrow">Waived if (optional)</span>
          <textarea name="fee_waiver" rows={2} defaultValue={card?.feeWaiver ?? ""} placeholder="e.g. spend ฿20,000 a year, or call to ask for a waiver" className="field" />
        </label>
      </Section>

      <label className="block space-y-1.5">
        <span className="eyebrow">Note (optional)</span>
        <textarea name="note" rows={2} defaultValue={card?.note ?? ""} placeholder="e.g. 5% back online, lounge access, Netflix is on this card" className="field" />
      </label>
    </div>
  );
}
