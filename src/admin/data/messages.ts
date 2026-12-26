import { formatDate, weekdayShort } from "./format";
import { addMinutes } from "./ledgerMath";
import { slotTime } from "./slots";
import type { Booking, BookingSlot } from "./types";

/** Ready reply to the client for a reviewed slot, or null while it still waits for a decision. */
export function replyText(b: Booking, s: BookingSlot): string | null {
  const hello = `Cześć ${b.contact.fullName.trim().split(/\s+/)[0]}, tu Wojtek (Good Math). `;
  const at = (t: { date: string; start: string }) => `${formatDate(t.date)} (${weekdayShort(t.date)}) o ${t.start}`;
  switch (s.status) {
    case "approved": {
      const t = slotTime(s);
      const place = b.where === "online" ? "online" : "ul. Chodecka 1, Warszawa";
      return `${hello}Potwierdzam lekcję ${formatDate(t.date)} (${weekdayShort(t.date)}), ${t.start}–${addMinutes(t.start, s.durationMinutes)}, ${place}. Do zobaczenia!`;
    }
    case "proposed":
      return s.proposed ? `${hello}Termin ${at(s)} jest zajęty. Czy pasuje Ci ${at(s.proposed)}? Daj znać :)` : null;
    case "rejected":
      return `${hello}Niestety termin ${at(s)} nie jest możliwy. Napisz proszę, co jeszcze Ci pasuje, albo wybierz inny na stronie.`;
    default:
      return null;
  }
}
