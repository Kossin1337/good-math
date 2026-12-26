import type { Client, LedgerEntry, PaymentMethod } from "./types";

export type LedgerRow = LedgerEntry & { balanceAfter: number };

/** Chronological order: by date, then by creation time, so same-day rows keep their input order. */
export function sortChronologically(entries: LedgerEntry[]): LedgerEntry[] {
  return [...entries].sort((a, b) =>
    a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date)
  );
}

/**
 * Balance per client = Σ paid − Σ price.
 * Negative → the client owes money, positive → prepaid credit.
 * Returns rows in chronological order with the client's balance right after that row.
 */
export function withRunningBalance(entries: LedgerEntry[]): LedgerRow[] {
  const running = new Map<string, number>();
  return sortChronologically(entries).map((e) => {
    const next = round2((running.get(e.clientId) ?? 0) + e.paid - e.price);
    running.set(e.clientId, next);
    return { ...e, balanceAfter: next };
  });
}

export function clientBalances(entries: LedgerEntry[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of entries) out.set(e.clientId, round2((out.get(e.clientId) ?? 0) + e.paid - e.price));
  return out;
}

export interface LedgerSummary {
  charged: number;
  collected: number;
  byMethod: Record<PaymentMethod, number>;
  outstanding: number; // sum of negative balances (as a positive number)
  credit: number; // sum of positive balances
  lessons: number;
}

/**
 * Totals of `entries`. Debt and credit come from `balanceEntries`, which must hold the clients'
 * complete history: a month on its own would show a client who prepaid earlier as owing money.
 */
export function summarize(entries: LedgerEntry[], balanceEntries: LedgerEntry[] = entries): LedgerSummary {
  const byMethod: Record<PaymentMethod, number> = { cash: 0, blik: 0, transfer: 0, none: 0 };
  let charged = 0;
  let collected = 0;
  let lessons = 0;
  for (const e of entries) {
    charged += e.price;
    collected += e.paid;
    byMethod[e.method] += e.paid;
    if (e.price > 0) lessons += 1;
  }
  let outstanding = 0;
  let credit = 0;
  for (const b of clientBalances(balanceEntries).values()) {
    if (b < 0) outstanding += -b;
    else credit += b;
  }
  return {
    charged: round2(charged),
    collected: round2(collected),
    byMethod,
    outstanding: round2(outstanding),
    credit: round2(credit),
    lessons,
  };
}

export function minutesBetween(start: string, end: string): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  return eh * 60 + em - (sh * 60 + sm);
}

export function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  const total = h * 60 + m + minutes;
  const hh = Math.floor(total / 60) % 24;
  const mm = total % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function priceFor(minutes: number, hourlyRate: number): number {
  return round2((minutes / 60) * hourlyRate);
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Initials shown next to the client code, e.g. "Gabriela Wiśniewska" → "GW". */
export function initials(fullName: string): string {
  return fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("");
}

export function nextClientCode(existing: Client[]): string {
  const max = existing.reduce((m, c) => {
    const n = Number(c.code.replace(/\D/g, ""));
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return `K-${String(max + 1).padStart(3, "0")}`;
}

/** Rows of a CSV export; semicolon-separated so Excel (PL locale) opens it directly. */
export function toCsv(rows: LedgerRow[], clientsById: Map<string, Client>): string {
  const head = ["Data", "Klient", "Kod", "Godzina", "Cena", "Zapłacono", "Metoda", "Saldo", "Info"];
  const lines = rows.map((r) => {
    const c = clientsById.get(r.clientId);
    return [
      r.date,
      c?.fullName ?? "",
      c?.code ?? "",
      `${r.start}-${r.end}`,
      r.price.toFixed(2).replace(".", ","),
      r.paid.toFixed(2).replace(".", ","),
      r.method,
      r.balanceAfter.toFixed(2).replace(".", ","),
      r.note.replace(/[\r\n;]+/g, " "),
    ].join(";");
  });
  return [head.join(";"), ...lines].join("\n");
}
