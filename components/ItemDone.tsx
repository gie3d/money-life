"use client";

import { useOptimistic, useTransition } from "react";
import { setPlanItemDone } from "@/app/actions/plans";

/** A tick box in front of an income: ticked once it has been received. Saves as soon as it changes. */
export default function ItemDone({ itemId, done, label }: { itemId: number; done: boolean; label: string }) {
  const [shown, setShown] = useOptimistic(done);
  const [pending, start] = useTransition();
  return (
    <input
      type="checkbox"
      checked={shown}
      disabled={pending}
      aria-label={label}
      onChange={(e) => {
        const next = e.target.checked;
        start(async () => {
          setShown(next);
          await setPlanItemDone(itemId, next);
        });
      }}
      className="size-5 shrink-0 cursor-pointer accent-[var(--brand)] disabled:cursor-wait"
    />
  );
}
