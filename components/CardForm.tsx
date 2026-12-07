"use client";

import { useActionState, useState } from "react";
import { createCard, updateCard } from "@/app/actions/cards";
import CardFields, { type ProductOption } from "./CardFields";
import EditDialog from "./EditDialog";
import type { PayFrom } from "./BillFields";
import type { FormState } from "@/app/actions/auth";
import type { CreditCard } from "@/lib/types";

type Props = { currency: string; banks: string[]; accounts: PayFrom[]; products: ProductOption[] };

/** The "Add a card" card. */
export default function CardForm({ currency, banks, accounts, products }: Props) {
  // The fields hold their own state, so a saved card is cleared by starting them afresh.
  const [fresh, setFresh] = useState(0);
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const result = await createCard(prev, form);
    if (!result?.error) setFresh((n) => n + 1);
    return result;
  }, undefined);
  return (
    <form action={action} className="card space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="text-lg">Add a card</h2>
        <p className="text-xs text-ink-3">Only the bank, a name and at most the last 4 digits: never the full card number.</p>
      </div>
      <CardFields key={fresh} currency={currency} banks={banks} accounts={accounts} products={products} />
      {state?.error && <p role="alert" className="rounded-xl bg-miss-soft px-3 py-2 text-sm font-medium text-miss-text">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "Adding…" : "Add card"}</button>
    </form>
  );
}

/** A pencil that opens a card in a dialog to change it. */
export function EditCardButton({ card, ...props }: Props & { card: CreditCard }) {
  return (
    <EditDialog label={`Edit ${card.bank} ${card.name}`} title="Edit card" wide>
      {(close) => <EditForm card={card} {...props} onDone={close} />}
    </EditDialog>
  );
}

function EditForm({ card, currency, banks, accounts, products, onDone }: Props & { card: CreditCard; onDone: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const result = await updateCard(card.id, prev, form);
    if (!result?.error) onDone();
    return result;
  }, undefined);
  return (
    <form action={action} className="space-y-4">
      <h2 className="text-lg">Edit card</h2>
      <CardFields currency={currency} card={card} banks={banks} accounts={accounts} products={products} />
      {state?.error && <p role="alert" className="rounded-xl bg-miss-soft px-3 py-2 text-sm font-medium text-miss-text">{state.error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className="btn btn-quiet">Cancel</button>
        <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save changes"}</button>
      </div>
    </form>
  );
}
