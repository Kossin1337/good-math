import type { Device, Section, SiteEvent } from "../../analytics/classify";
import { addDays, addMonths, daysBetween, toWarsaw, weekday } from "./dates";
import { slotTime } from "./slots";
import { clientBalances, minutesBetween, round2 } from "./ledgerMath";
import type { Booking, Client, LedgerEntry, PaymentMethod, Visit } from "./types";

/* --------------------------------- periods --------------------------------- */

export const PERIODS = { "7d": "7 dni", "28d": "28 dni", "12w": "12 tygodni", "12m": "12 miesięcy" } as const;
export type PeriodKey = keyof typeof PERIODS;

export interface Range {
  from: string; // inclusive
  to: string; // inclusive
}
export interface Bucket extends Range {
  key: string;
}
export interface Period {
  key: PeriodKey;
  current: Range;
  previous: Range;
  unit: "day" | "week" | "month";
}

/**
 * Whole weeks (7 / 28 / 84 days) so both halves of a comparison contain the same weekdays.
 * 12 months is compared with the same calendar span one year earlier.
 */
export function makePeriod(key: PeriodKey, today: string): Period {
  if (key === "12m") {
    const from = `${addMonths(today, -11).slice(0, 7)}-01`;
    return { key, unit: "month", current: { from, to: today }, previous: { from: addMonths(from, -12), to: addMonths(today, -12) } };
  }
  const days = key === "7d" ? 7 : key === "28d" ? 28 : 84;
  const from = addDays(today, -(days - 1));
  return {
    key,
    unit: key === "12w" ? "week" : "day",
    current: { from, to: today },
    previous: { from: addDays(from, -days), to: addDays(from, -1) },
  };
}

export function makeBuckets(range: Range, unit: Period["unit"]): Bucket[] {
  const out: Bucket[] = [];
  let from = range.from;
  while (from <= range.to) {
    const next = unit === "day" ? addDays(from, 1) : unit === "week" ? addDays(from, 7) : `${addMonths(from, 1).slice(0, 7)}-01`;
    const end = addDays(next, -1);
    out.push({ key: from, from, to: end < range.to ? end : range.to });
    from = next;
  }
  return out;
}

/**
 * Whether history reaches back far enough for a fair comparison. Records that begin halfway
 * through the previous period would make any growth look bigger than it was.
 */
export function isComparable(dates: string[], period: Period): boolean {
  if (!dates.length) return false;
  const first = dates.reduce((a, b) => (a < b ? a : b));
  const { from, to } = period.previous;
  return first <= addDays(from, Math.ceil(daysBetween(from, to) * 0.15));
}

export const inRange = (date: string, r: Range) => date >= r.from && date <= r.to;

export function sumByBucket<T>(rows: T[], buckets: Bucket[], date: (r: T) => string, value: (r: T) => number): number[] {
  const out = buckets.map(() => 0);
  for (const r of rows) {
    const d = date(r);
    const i = buckets.findIndex((b) => inRange(d, b));
    if (i >= 0) out[i] = round2(out[i] + value(r));
  }
  return out;
}

export const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

export const ratio = (a: number, b: number): number | null => (b > 0 ? a / b : null);

function countBy<T>(rows: T[], key: (r: T) => string): { key: string; count: number }[] {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + 1);
  return [...m].map(([k, count]) => ({ key: k, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/* --------------------------------- website --------------------------------- */

export const FUNNEL: { event: SiteEvent | null; label: string }[] = [
  { event: null, label: "Wejście na stronę" },
  { event: "booking_open", label: "Otwarcie kalendarza" },
  { event: "slot_pick", label: "Wybór terminu" },
  { event: "booking_form", label: "Przejście do danych" },
  { event: "booking_sent", label: "Wysłane zgłoszenie" },
];

/** Stayed 15 s, saw another section, or did anything at all. */
export const isEngaged = (v: Visit) => v.seconds >= 15 || v.sections.length > 1 || v.events.length > 0;

export interface SourceRow {
  source: string;
  visits: number;
  engaged: number;
  leads: number; // booking or contact form sent
}

export function webStats(all: Visit[], range: Range) {
  const visits = all.map((v) => ({ ...v, ...toWarsaw(v.startedAt) })).filter((v) => inRange(v.date, range));
  const has = (e: SiteEvent) => visits.filter((v) => v.events.includes(e)).length;
  const isLead = (v: Visit) => v.events.includes("booking_sent") || v.events.includes("contact_sent");

  const steps = FUNNEL.map((s) => s.event);
  const funnel = FUNNEL.map((s, i) => ({
    label: s.label,
    // a later step implies the earlier ones, so the funnel can never widen
    count: i === 0 ? visits.length : visits.filter((v) => steps.slice(i).some((e) => e && v.events.includes(e))).length,
  }));

  const sources = new Map<string, SourceRow>();
  for (const v of visits) {
    const r = sources.get(v.source) ?? { source: v.source, visits: 0, engaged: 0, leads: 0 };
    r.visits += 1;
    if (isEngaged(v)) r.engaged += 1;
    if (isLead(v)) r.leads += 1;
    sources.set(v.source, r);
  }

  // [weekday][two-hour block]
  const heat = Array.from({ length: 7 }, () => Array<number>(12).fill(0));
  for (const v of visits) heat[weekday(v.date)][v.hour >> 1] += 1;

  const engaged = visits.filter(isEngaged);
  return {
    rows: visits,
    visits: visits.length,
    engagedRate: ratio(engaged.length, visits.length),
    leads: visits.filter(isLead).length,
    leadRate: ratio(visits.filter(isLead).length, visits.length),
    medianSeconds: median(engaged.map((v) => v.seconds)),
    funnel,
    sources: [...sources.values()].sort((a, b) => b.visits - a.visits || a.source.localeCompare(b.source)),
    devices: (["mobile", "tablet", "desktop"] as Device[]).map((d) => {
      const own = visits.filter((v) => v.device === d);
      return { device: d, visits: own.length, leads: own.filter(isLead).length };
    }),
    sections: (["about", "reviews", "prices", "contact"] as Section[]).map((s) => ({
      section: s,
      count: visits.filter((v) => v.sections.includes(s)).length,
    })),
    actions: {
      booking: has("booking_sent"),
      contact: has("contact_sent"),
      phone: has("phone_click"),
      map: has("map_click"),
      errors: has("booking_error"),
    },
    heat,
  };
}
export type WebStats = ReturnType<typeof webStats>;

/* --------------------------------- business -------------------------------- */

const isLesson = (e: LedgerEntry) => e.price > 0;

/** First lesson hour shown in the lessons heatmap; one column per hour up to 22:00. */
export const LESSON_HOURS = Array.from({ length: 14 }, (_, i) => i + 8);

export function businessStats(ledger: LedgerEntry[], bookings: Booking[], period: Period) {
  const inside = (r: Range) => ledger.filter((e) => inRange(e.date, r));
  const calc = (range: Range) => {
    const rows = inside(range);
    const lessons = rows.filter(isLesson);
    const minutes = lessons.reduce((n, e) => n + Math.max(0, minutesBetween(e.start, e.end)), 0);
    const charged = round2(rows.reduce((n, e) => n + e.price, 0));
    const requests = bookings.filter((b) => inRange(toWarsaw(b.createdAt).date, range));
    return {
      rows,
      lessonRows: lessons,
      lessons: lessons.length,
      hours: round2(minutes / 60),
      charged,
      collected: round2(rows.reduce((n, e) => n + e.paid, 0)),
      hourly: minutes ? round2(charged / (minutes / 60)) : null,
      clients: new Set(lessons.map((e) => e.clientId)),
      requests,
    };
  };
  const cur = calc(period.current);
  const prev = calc(period.previous);

  const firstLesson = new Map<string, string>();
  for (const e of ledger) {
    if (!isLesson(e)) continue;
    const f = firstLesson.get(e.clientId);
    if (!f || e.date < f) firstLesson.set(e.clientId, e.date);
  }
  const newClients = (r: Range) => [...firstLesson.values()].filter((d) => inRange(d, r)).length;

  const byMethod: Record<PaymentMethod, number> = { cash: 0, blik: 0, transfer: 0, none: 0 };
  const perClient = new Map<string, { clientId: string; charged: number; lessons: number }>();
  const heat = Array.from({ length: 7 }, () => LESSON_HOURS.map(() => 0));
  for (const e of cur.rows) byMethod[e.method] = round2(byMethod[e.method] + e.paid);
  for (const e of cur.lessonRows) {
    const c = perClient.get(e.clientId) ?? { clientId: e.clientId, charged: 0, lessons: 0 };
    c.charged = round2(c.charged + e.price);
    c.lessons += 1;
    perClient.set(e.clientId, c);
    const start = Number(e.start.slice(0, 2)) * 60 + Number(e.start.slice(3, 5));
    const end = start + minutesBetween(e.start, e.end);
    LESSON_HOURS.forEach((h, i) => {
      const overlap = Math.min(end, h * 60 + 60) - Math.max(start, h * 60);
      if (overlap > 0) heat[weekday(e.date)][i] += overlap / 60;
    });
  }

  const slots = cur.requests.flatMap((b) => b.slots.map((s) => ({ ...s, createdAt: b.createdAt })));
  const decided = slots.filter((s) => s.status === "approved" || s.status === "rejected");
  const returned = [...prev.clients].filter((c) => cur.clients.has(c)).length;

  return {
    cur,
    prev,
    newClients: newClients(period.current),
    prevNewClients: newClients(period.previous),
    retention: { returned, of: prev.clients.size, rate: ratio(returned, prev.clients.size) },
    byMethod,
    topClients: [...perClient.values()].sort((a, b) => b.charged - a.charged),
    heat,
    slots: slots.length,
    acceptance: { approved: decided.filter((s) => s.status === "approved").length, decided: decided.length },
    responseHours: median(
      slots.filter((s) => s.decidedAt).map((s) => Math.max(0, +new Date(s.decidedAt!) - +new Date(s.createdAt)) / 3_600_000)
    ),
    leadDays: median(slots.filter((s) => s.date).map((s) => daysBetween(toWarsaw(s.createdAt).date, s.date))),
    schools: countBy(cur.requests, (b) => b.school || "Brak danych"),
    where: countBy(cur.requests, (b) => b.where || "Brak danych"),
  };
}

/* -------------------------------- dashboard -------------------------------- */

export const INACTIVE_DAYS = 21;
const INACTIVE_MAX_DAYS = 120; // older than this = former client, not a reminder

export interface AttentionItem {
  kind: "pending" | "debt" | "prepaid" | "inactive";
  clientId?: string;
  count?: number;
  amount?: number;
  days?: number;
}

export function upcomingLessons(bookings: Booking[], today: string, days = 7) {
  const range = { from: today, to: addDays(today, days - 1) };
  return bookings
    .flatMap((b) => b.slots.filter((s) => s.status === "approved" && inRange(slotTime(s).date, range)).map((slot) => ({ booking: b, slot, ...slotTime(slot) })))
    .sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
}

export function attentionItems(bookings: Booking[], clients: Client[], ledger: LedgerEntry[], today: string, now: Date): AttentionItem[] {
  const out: AttentionItem[] = [];

  const waiting = bookings.filter((b) => b.slots.some((s) => s.status === "requested"));
  if (waiting.length) {
    const oldest = Math.min(...waiting.map((b) => +new Date(b.createdAt)));
    out.push({
      kind: "pending",
      count: waiting.reduce((n, b) => n + b.slots.filter((s) => s.status === "requested").length, 0),
      days: Math.floor((+now - oldest) / 86_400_000),
    });
  }

  const past = ledger.filter((e) => e.date <= today);
  const balances = clientBalances(past);
  const lastLesson = new Map<string, LedgerEntry>();
  for (const e of past) {
    if (isLesson(e) && e.date >= (lastLesson.get(e.clientId)?.date ?? "")) lastLesson.set(e.clientId, e);
  }
  const booked = new Set(
    bookings.filter((b) => b.clientId && b.slots.some((s) => slotTime(s).date >= today && s.status !== "rejected")).map((b) => b.clientId)
  );
  for (const e of ledger) if (e.date > today) booked.add(e.clientId);

  const debts: AttentionItem[] = [];
  const prepaid: AttentionItem[] = [];
  const inactive: AttentionItem[] = [];
  for (const c of clients) {
    const balance = balances.get(c.id) ?? 0;
    const last = lastLesson.get(c.id);
    const since = last ? daysBetween(last.date, today) : 0;
    if (balance < 0) debts.push({ kind: "debt", clientId: c.id, amount: -balance, days: since });
    if (last && balance > 0 && balance < last.price) prepaid.push({ kind: "prepaid", clientId: c.id, amount: balance });
    if (last && since >= INACTIVE_DAYS && since <= INACTIVE_MAX_DAYS && !booked.has(c.id)) {
      inactive.push({ kind: "inactive", clientId: c.id, days: since });
    }
  }
  debts.sort((a, b) => b.amount! - a.amount!);
  inactive.sort((a, b) => a.days! - b.days!);
  return [...out, ...debts, ...prepaid, ...inactive];
}
