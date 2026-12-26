import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../utils/firebase";
import { clipToDay, lessonAt, type Interval } from "./schedule";

const TIMEOUT_MS = 6000;

/** Busy times from Wojtek's Google Calendar, via our server. */
async function calendarBusy(dateISO: string): Promise<Interval[]> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`/api/freebusy?date=${dateISO}`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`freebusy ${res.status}`);
    const events = (await res.json()) as { start: string; end: string }[];
    return events.map((e) => clipToDay(e, dateISO)).filter((i): i is Interval => i !== null);
  } finally {
    window.clearTimeout(timer);
  }
}

/** Lessons already accepted or offered in the owner panel (times only, no personal data). */
async function acceptedLessons(dateISO: string): Promise<Interval[]> {
  if (!import.meta.env.VITE_FIREBASE_API_KEY) return [];
  const read = getDocs(query(collection(db, "busy"), where("date", "==", dateISO)));
  const timeout = new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error("busy timeout")), TIMEOUT_MS));
  const snap = await Promise.race([read, timeout]);
  return snap.docs.map((d) => lessonAt(d.data().start as string, d.data().durationMinutes as number));
}

export interface DayAvailability {
  busy: Interval[];
  /** False when a source could not be read, so some of the "free" times may be taken. */
  verified: boolean;
}

export async function fetchAvailability(dateISO: string): Promise<DayAvailability> {
  const results = await Promise.allSettled([calendarBusy(dateISO), acceptedLessons(dateISO)]);
  for (const r of results) if (r.status === "rejected") console.warn("Availability:", r.reason);
  return {
    busy: results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])),
    verified: results.every((r) => r.status === "fulfilled"),
  };
}
