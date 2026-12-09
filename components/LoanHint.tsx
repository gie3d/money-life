import Link from "next/link";
import { ADD_DEBT_HREF } from "@/lib/guidance";

/**
 * Shown under a plan cost or a bill whose name reads like a loan payment. A note, not a block: it can still be saved,
 * for the rare case it's meant (a loan's interest alone, say).
 */
export default function LoanHint({ className = "" }: { className?: string }) {
  return (
    <p role="note" className={`rounded-xl bg-brand-soft px-3 py-2 text-sm text-ink-2 ${className}`}>
      <span className="font-semibold text-ink">This looks like a loan payment.</span> Paying down a loan doesn&apos;t make you poorer: your cash and what
      you owe go down together. Counted here it would read as spending. <Link href={ADD_DEBT_HREF} className="font-semibold text-brand-dk underline">Add the loan as a debt</Link> instead,
      and record each payment on it.
    </p>
  );
}
