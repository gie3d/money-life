/**
 * The app's sections and the pages under each. The top bar (and the bottom bar on a phone) shows the sections;
 * a section with more than one page shows them as tabs at the top of each.
 */
export type SectionId = "home" | "assets" | "spending" | "future" | "journal";

export type SubPage = { href: string; label: string; hint: string };

export const SECTIONS: { id: SectionId; href: string; label: string; pages: SubPage[] }[] = [
  { id: "home", href: "/", label: "Home", pages: [] },
  {
    id: "assets",
    href: "/accounts",
    label: "Assets",
    pages: [
      { href: "/accounts", label: "Assets", hint: "What you own" },
      { href: "/allocation", label: "Allocation", hint: "Where it sits" },
      { href: "/performance", label: "Performance", hint: "How it's done" },
    ],
  },
  {
    id: "spending",
    href: "/spending",
    label: "Spending",
    pages: [
      { href: "/spending", label: "Everyday", hint: "Daily life, by month" },
      { href: "/spending/hobbies", label: "Hobbies", hint: "Trips & gadgets, by year" },
      { href: "/spending/cards", label: "Credit cards", hint: "Due dates & yearly fees" },
      { href: "/spending/flow", label: "Money flow", hint: "Where each month went" },
    ],
  },
  {
    id: "future",
    href: "/goals",
    label: "Future",
    pages: [
      { href: "/goals", label: "Goals", hint: "Saving toward a target" },
      { href: "/plans?tab=income", label: "Plan – Income", hint: "Money coming in" },
      { href: "/plans", label: "Plan – Spending", hint: "Paying for something" },
      { href: "/bills", label: "Bills", hint: "Paying every month" },
      { href: "/tax", label: "ภาษี", hint: "ภาษีเงินได้ รายปี" },
    ],
  },
  // Not a tab group: on a phone it isn't in the bottom bar but behind a small button (see Nav).
  { id: "journal", href: "/journal", label: "Journal", pages: [] },
];

/** The section a path belongs to, if any. */
export function sectionOf(pathname: string): SectionId | null {
  if (pathname === "/") return "home";
  if (pathname === "/journal" || pathname.startsWith("/journal/")) return "journal";
  for (const s of SECTIONS) if (s.pages.some((p) => pathname === p.href || pathname.startsWith(`${p.href}/`))) return s.id;
  return null;
}

/** Paths of the Record flow: the + button is shown as active on them. */
export const isRecordPath = (pathname: string) => ["/record", "/update", "/welcome"].some((p) => pathname === p || pathname.startsWith(`${p}/`));
