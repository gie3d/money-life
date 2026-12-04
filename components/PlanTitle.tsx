"use client";

import { useActionState } from "react";
import EditDialog from "./EditDialog";
import { renamePlan } from "@/app/actions/plans";
import type { FormState } from "@/app/actions/auth";

/** A plan's title, with a pencil beside it to rename the plan. */
export default function PlanTitle({ planId, name, archived }: { planId: number; name: string; archived: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <h1 className="text-3xl">{name}{archived && <span className="ml-3 align-middle text-sm font-semibold text-ink-3">archived</span>}</h1>
      <EditDialog label="Rename plan" title="Rename plan">
        {(close) => <RenameForm planId={planId} name={name} onDone={close} />}
      </EditDialog>
    </div>
  );
}

function RenameForm({ planId, name, onDone }: { planId: number; name: string; onDone: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const result = await renamePlan(planId, prev, form);
    if (!result?.error) onDone();
    return result;
  }, undefined);
  return (
    <form action={action} className="space-y-4">
      <h2 className="text-lg">Rename plan</h2>
      <label className="block space-y-1.5">
        <span className="eyebrow">Name</span>
        <input name="name" required maxLength={80} defaultValue={name} autoFocus className="field" />
      </label>
      {state?.error && <p role="alert" className="rounded-xl bg-miss-soft px-3 py-2 text-sm font-medium text-miss-text">{state.error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className="btn btn-quiet">Cancel</button>
        <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save name"}</button>
      </div>
    </form>
  );
}
