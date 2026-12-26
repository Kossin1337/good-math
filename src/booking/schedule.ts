/** Pure booking-time logic: opening hours, what fits where, and how busy times map onto a day. */

export const STEP_MINUTES = 30;
export const MAX_SLOTS = 10; // same limit as firestore.rules → meetings
export const DAYS_AHEAD = 30;

/** Opening hours by Date.getDay() (0 = Sunday); null = closed. */
export const WORKING_HOURS: Record<number, { start: number; end: number } | null> = {
  0: { start: 10, end: 16 },
  1: { start: 13, end: 21 },
  2: { start: 15, end: 21 },
  3: { start: 12, end: 21 },
  4: { start: 12, end: 20 },
  5: { start: 13, end: 20 },
  6: null,
};

/** A stretch of one day, "HH:MM" to "HH:MM"; "24:00" means the end of the day. */
export interface Interval {
  start: string;
  end: string;
}

export interface MeetingSlot {
  id: string;
  dateISO: string; // yyyy-mm-dd
  weekday: string;
  startHour: number;
  startMinute: number;
  durationMinutes: number;
}

export interface Cell extends Interval {
  /** A lesson of the chosen length can start here. */
  canStart: boolean;
  /** Nothing is booked in this half hour. */
  free: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const toTime = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

export const overlaps = (a: Interval, b: Interval) => toMinutes(a.start) < toMinutes(b.end) && toMinutes(b.start) < toMinutes(a.end);

export const lessonAt = (start: string, durationMinutes: number): Interval => ({
  start,
  end: toTime(toMinutes(start) + durationMinutes),
});

/** Half-hour cells of a working day. A lesson may only start where all of it fits before closing and between busy times. */
export function dayCells(hours: { start: number; end: number } | null, durationMinutes: number, busy: Interval[]): Cell[] {
  if (!hours) return [];
  const cells: Cell[] = [];
  const close = hours.end * 60;
  for (let t = hours.start * 60; t < close; t += STEP_MINUTES) {
    const start = toTime(t);
    const isFree = (i: Interval) => !busy.some((b) => overlaps(i, b));
    cells.push({
      ...lessonAt(start, STEP_MINUTES),
      free: isFree(lessonAt(start, STEP_MINUTES)),
      canStart: t + durationMinutes <= close && isFree(lessonAt(start, durationMinutes)),
    });
  }
  return cells;
}

const warsaw = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Warsaw",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const inWarsaw = (iso: string) => {
  const p = Object.fromEntries(warsaw.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
};

/** The part of an event that falls on `dateISO`, or null. Handles all-day and overnight events. */
export function clipToDay(event: { start: string; end: string }, dateISO: string): Interval | null {
  const s = inWarsaw(event.start);
  const e = inWarsaw(event.end);
  if (s.date > dateISO || e.date < dateISO) return null;
  const start = s.date < dateISO ? "00:00" : s.time;
  const end = e.date > dateISO ? "24:00" : e.time;
  return start < end ? { start, end } : null;
}

export const toDateISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function makeSlot(day: Date, start: string, durationMinutes: number): MeetingSlot {
  const dateISO = toDateISO(day);
  return {
    id: `${dateISO}T${start}`,
    dateISO,
    weekday: day.toLocaleDateString("pl-PL", { weekday: "long" }),
    startHour: Number(start.slice(0, 2)),
    startMinute: Number(start.slice(3, 5)),
    durationMinutes,
  };
}

export const slotInterval = (s: MeetingSlot): Interval => lessonAt(`${pad(s.startHour)}:${pad(s.startMinute)}`, s.durationMinutes);

export const sortSlots = (slots: MeetingSlot[]) => [...slots].sort((a, b) => a.id.localeCompare(b.id));
