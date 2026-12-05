/**
 * Reads a month-end account value out of a brokerage statement's text. Only the
 * statement's end date and ending value are used: no transactions.
 */
export type StatementValue = {
  /** Statement period end, YYYY-MM-DD. */
  date: string | null;
  /** Ending account value. */
  value: number | null;
  /** Last digits of the account number, when the statement shows one. */
  accountTail: string | null;
};

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const AMOUNT = "\\(?-?\\$?\\s?-?\\d{1,3}(?:,\\d{3})*(?:\\.\\d{2})\\)?";

// Most specific first: some statements also list "Total Value" of a single section.
const VALUE_LABELS = [
  "ending account value",
  "total account value",
  "ending net liquidating value",
  "net liquidating value",
  "net liquidation value",
  "ending value",
  "ending balance",
  "closing balance",
  "account value",
];

const pad = (n: number) => String(n).padStart(2, "0");

function iso(year: number, month: number, day: number): string | null {
  if (year < 100) year += 2000;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

const monthIndex = (name: string) => MONTHS.findIndex((m) => m.startsWith(name.toLowerCase().replace(".", "").slice(0, 3))) + 1;

export function parseAmountText(raw: string): number | null {
  const negative = /^\(.*\)$/.test(raw.trim()) || raw.includes("-");
  const n = Number(raw.replace(/[^\d.]/g, ""));
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

/** The period's end date. */
export function findPeriodEnd(text: string): string | null {
  const t = text.replace(/\s+/g, " ");
  const tries: [RegExp, (m: RegExpMatchArray) => string | null][] = [
    // "November 1, 2026 - November 30, 2026", "Nov 1 - Nov 30, 2026", "October 31 to November 30, 2026"
    [new RegExp(`${MONTH}\\s+\\d{1,2}(?:,\\s*\\d{4})?\\s*(?:-|–|—|to|through)\\s*${MONTH}\\s+(\\d{1,2}),?\\s*(\\d{4})`, "i"),
      (m) => iso(Number(m[4]), monthIndex(m[2]), Number(m[3]))],
    // "November 1-30, 2026"
    [new RegExp(`${MONTH}\\s+\\d{1,2}\\s*(?:-|–|—)\\s*(\\d{1,2}),?\\s*(\\d{4})`, "i"),
      (m) => iso(Number(m[3]), monthIndex(m[1]), Number(m[2]))],
    // "11/01/2026 - 11/30/2026", "11/01/26 to 11/30/26"
    [/\d{1,2}\/\d{1,2}\/\d{2,4}\s*(?:-|–|—|to|through)\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})/i,
      (m) => iso(Number(m[3]), Number(m[1]), Number(m[2]))],
    // "as of November 30, 2026"
    [new RegExp(`as of\\s+${MONTH}\\s+(\\d{1,2}),?\\s*(\\d{4})`, "i"), (m) => iso(Number(m[3]), monthIndex(m[1]), Number(m[2]))],
  ];
  for (const [re, toDate] of tries) {
    const m = t.match(re);
    const d = m && toDate(m);
    if (d) return d;
  }
  return null;
}

/** The ending account value: the first amount after the most specific label found. */
export function findEndingValue(text: string): number | null {
  const t = text.replace(/\s+/g, " ");
  for (const label of VALUE_LABELS) {
    const re = new RegExp(`${label.replace(/ /g, "\\s*")}[^$\\d(]{0,60}(${AMOUNT})`, "i");
    const m = t.match(re);
    if (m) {
      const v = parseAmountText(m[1]);
      if (v !== null) return v;
    }
  }
  return null;
}

export function findAccountTail(text: string): string | null {
  const m = text.replace(/\s+/g, " ").match(/account\s*(?:number|no\.?|#)\s*:?\s*([\dX*•.\- ]{4,20}\d)/i);
  if (!m) return null;
  const digits = m[1].replace(/\D/g, "");
  return digits.length >= 3 ? digits.slice(-3) : null;
}

export function parseStatementText(text: string): StatementValue {
  return { date: findPeriodEnd(text), value: findEndingValue(text), accountTail: findAccountTail(text) };
}

/** The account whose name ends with the statement's account digits (e.g. "Rollover IRA ...927"). */
export function matchAccount<T extends { id: string; name: string }>(accounts: T[], tail: string | null): T | null {
  if (!tail) return null;
  const hits = accounts.filter((a) => a.name.replace(/\D/g, "").endsWith(tail));
  return hits.length === 1 ? hits[0] : null;
}
