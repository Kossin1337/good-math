import { addMinutes } from "./ledgerMath";
import type { Booking, BookingSlot } from "./types";

/** When a slot takes place. Once a new hour has been proposed (and maybe accepted), that hour counts. */
export const slotTime = (s: BookingSlot): { date: string; start: string } =>
  s.proposed && (s.status === "proposed" || s.status === "approved") ? s.proposed : { date: s.date, start: s.start };

/** Time blocked for other clients: accepted lessons and hours offered to someone. */
export interface TimeHold {
  date: string;
  start: string;
  durationMinutes: number;
}

export interface Conflict {
  name: string;
  start: string;
  end: string;
  status: BookingSlot["status"];
}

/** Other people's live slots that overlap this one. */
export function findConflicts(slot: BookingSlot, bookings: Booking[]): Conflict[] {
  if (slot.status === "rejected") return [];
  const own = slotTime(slot);
  const ownEnd = addMinutes(own.start, slot.durationMinutes);
  const out: Conflict[] = [];
  for (const b of bookings) {
    for (const s of b.slots) {
      if (s === slot || s.status === "rejected") continue;
      const t = slotTime(s);
      const end = addMinutes(t.start, s.durationMinutes);
      if (t.date === own.date && t.start < ownEnd && own.start < end) {
        out.push({ name: b.contact.fullName, start: t.start, end, status: s.status });
      }
    }
  }
  return out;
}
