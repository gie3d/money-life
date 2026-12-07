import Link from "next/link";
import type { ProductOption } from "./CardFields";
import { CATALOG } from "@/lib/card-catalog";
import type { Confidence } from "@/lib/card-catalog/schema";
import { describeWaiver, leftText, type WaiverProgress } from "@/lib/card-waiver";

/** The catalog as the card form offers it. */
export const productOptions = (): ProductOption[] =>
  CATALOG.map((p) => ({ id: p.id, issuer: p.issuer, name: p.name, fee: p.annualFee.amount, waiver: describeWaiver(p.waiver) }));

const PAGES = [
  { href: "/spending/cards", label: "My cards" },
  { href: "/spending/cards/advisor", label: "Which card to use?" },
  { href: "/spending/cards/market", label: "Worth another card?" },
];

/** Links between the card pages, under the section tabs. */
export function CardPages({ current }: { current: string }) {
  return (
    <nav aria-label="Credit card pages" className="flex flex-wrap gap-1.5">
      {PAGES.map((p) => (
        <Link key={p.href} href={p.href} aria-current={p.href === current ? "page" : undefined}
          className={`rounded-full px-3 py-1 text-xs font-semibold ${p.href === current ? "bg-ink text-surface" : "bg-surface-2 text-ink-2 hover:bg-line"}`}>
          {p.label}
        </Link>
      ))}
    </nav>
  );
}

export const baht = (n: number) => `฿${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

const CONFIDENCE: Record<Confidence, { label: string; cls: string }> = {
  official: { label: "bank's site", cls: "bg-go-soft text-go-text" },
  user_confirmed: { label: "you confirmed", cls: "bg-go-soft text-go-text" },
  third_party: { label: "third-party source", cls: "bg-sky-soft text-ink-2" },
  conflict: { label: "sources disagree", cls: "bg-miss-soft text-miss-text" },
  unknown: { label: "unverified", cls: "bg-surface-2 text-ink-3" },
};

/** Where a catalog fact comes from, so a guess never reads like a fact. */
export function Confidence({ value }: { value: Confidence }) {
  const c = CONFIDENCE[value];
  return <span className={`ml-1.5 inline-block rounded-full px-1.5 py-px align-middle text-[10px] font-semibold ${c.cls}`}>{c.label}</span>;
}

/** A waiver's progress as a bar with what's left and by when. */
export function WaiverBar({ progress, deadline, compact = false }: { progress: WaiverProgress; deadline: string; compact?: boolean }) {
  const share = Math.min(1, progress.current / progress.threshold);
  const by = new Date(`${deadline}T00:00:00Z`).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <div className="space-y-1">
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={progress.threshold} aria-valuenow={progress.current} aria-label={progress.description}>
        <div className={`h-full rounded-full ${progress.met ? "bg-go" : "bg-brand"}`} style={{ width: `${share * 100}%` }} />
      </div>
      <p className="text-xs text-ink-3">
        {progress.met
          ? "Waiver condition met with the spend logged."
          : `${leftText(progress)} more by ${by}${compact ? "" : ` (${progress.unit === "THB" ? baht(progress.current) : progress.current} of ${progress.unit === "THB" ? baht(progress.threshold) : progress.threshold} logged)`}`}
      </p>
    </div>
  );
}
