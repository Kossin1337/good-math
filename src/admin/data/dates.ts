/** Calendar arithmetic on "YYYY-MM-DD" strings, plus Europe/Warsaw conversion for timestamps. */

const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Warsaw",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

export function toWarsaw(instant: string | Date): { date: string; hour: number } {
  const p: Record<string, string> = {};
  for (const { type, value } of parts.formatToParts(new Date(instant))) p[type] = value;
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export const addDays = (date: string, n: number): string => {
  const d = utc(date);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};

/** Clamps to the last day of the target month (31 Mar − 1 month → 28/29 Feb). */
export const addMonths = (date: string, n: number): string => {
  const [y, m, day] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0));
  last.setUTCDate(Math.min(day, last.getUTCDate()));
  return iso(last);
};

export const daysBetween = (from: string, to: string): number => Math.round((+utc(to) - +utc(from)) / 86_400_000);

/** 0 = Monday … 6 = Sunday */
export const weekday = (date: string): number => (utc(date).getUTCDay() + 6) % 7;

export const WEEKDAYS = ["Pon", "Wt", "Śr", "Czw", "Pt", "Sob", "Nd"];
