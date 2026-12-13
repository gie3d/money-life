/** BTC Standard shows amounts in BTC, which is worth too much for two decimals to say anything. */
const BTC_DECIMALS = 6;

/** Always two decimals, whatever the currency (the exceptions are BTC, and the shortened chart axes, which ask for `notation: "compact"`). */
export const money = (n: number, currency: string, opts: Intl.NumberFormatOptions = {}) =>
  new Intl.NumberFormat("en-US", {
    style: "currency", currency,
    minimumFractionDigits: currency === "BTC" ? BTC_DECIMALS : 2, maximumFractionDigits: currency === "BTC" ? BTC_DECIMALS : 2, ...opts,
  }).format(n);

/** A shortened amount for a chart axis, such as THB 9.5K. */
export const compactMoney = (n: number, currency: string) =>
  money(n, currency, { notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: currency === "BTC" ? 3 : 2 });

/** A shortened amount with its sign, such as +THB 89.9K. */
export const signedCompact = (n: number, currency: string) => (n > 0 ? "+" : n < 0 ? "−" : "") + compactMoney(Math.abs(n), currency);

export const signedMoney = (n: number, currency: string) =>
  (n > 0 ? "+" : n < 0 ? "−" : "") + money(Math.abs(n), currency);

export const pct = (n: number | null, digits = 1) =>
  n === null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n * 100).toFixed(digits)}%`;

/** A date for a chart axis: "Mar 5" within about a year, "Mar 2024" over a longer span. */
export const axisDate = (iso: string, long: boolean) =>
  long
    ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })
    : day(iso, false);

/** True when a series runs over more than about a year, so its axis needs the year. */
export const spansYears = (points: { date: string }[]) =>
  points.length > 1 && Date.parse(points[points.length - 1].date) - Date.parse(points[0].date) > 330 * 86_400_000;

export const day = (iso: string, withYear = true) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: withYear ? "numeric" : undefined,
    timeZone: "UTC",
  });

/** Text class for a gain or loss. Colour is reserved for direction, never decoration. */
export const tone = (n: number) => (n > 0 ? "text-go-text" : n < 0 ? "text-miss-text" : "text-ink-3");

/** Price of one unit: two decimals like any amount, but a price under 1 keeps up to six so it doesn't round away. */
export const unitPrice = (n: number, currency: string) =>
  money(n, currency, n > 0 && n < 1 ? { maximumFractionDigits: 6 } : {});

export const units = (n: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 8 }).format(n);

/** A number as plain text for an input: no exponent form, no float noise. */
export const plainNumber = (n: number) => (String(n).includes("e") ? n.toFixed(8).replace(/\.?0+$/, "") : String(n));

/** "2026-12" as "Dec 2026". */
export const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

/** Age in whole years on `date` for someone born on `birth` (both yyyy-mm-dd): the birthday counts from its own day. */
export const ageOn = (birth: string, date: string) =>
  +date.slice(0, 4) - +birth.slice(0, 4) - (date.slice(5) < birth.slice(5) ? 1 : 0);

/** A date for a chart's hover, with the age on it when a birth date is known: "12 Mar 2041 · age 50". */
export const dayWithAge = (date: string, birth?: string | null) => (birth ? `${day(date)} · age ${ageOn(birth, date)}` : day(date));
