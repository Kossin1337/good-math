import { useEffect, useRef, useState } from "react";
import type { Booking } from "../data/types";

/**
 * Browser notification + tab title badge for new requests while the panel is open.
 * (Push to a closed phone comes later with Firebase Cloud Messaging, see docs/BOOKING_SYSTEM.md.)
 */
export function useNewBookingAlerts(bookings: Booking[], loading: boolean) {
  const seen = useRef<Set<string> | null>(null);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    typeof Notification === "undefined" ? "unsupported" : Notification.permission
  );

  const pending = bookings.reduce((n, b) => n + b.slots.filter((s) => s.status === "requested").length, 0);

  useEffect(() => {
    document.title = pending > 0 ? `(${pending}) Panel | Good Math` : "Panel | Good Math";
    return () => {
      document.title = "Good Math | Korepetycje";
    };
  }, [pending]);

  useEffect(() => {
    if (loading) return;
    if (!seen.current) {
      seen.current = new Set(bookings.map((b) => b.id));
      return;
    }
    const fresh = bookings.filter((b) => !seen.current!.has(b.id));
    fresh.forEach((b) => seen.current!.add(b.id));
    if (fresh.length && permission === "granted") {
      for (const b of fresh) {
        const first = b.slots[0];
        new Notification("Nowe zgłoszenie – Good Math", {
          body: `${b.contact.fullName}: ${first ? `${first.date} ${first.start}` : ""}${b.slots.length > 1 ? ` (+${b.slots.length - 1})` : ""}`,
          tag: b.id,
        });
      }
    }
  }, [bookings, loading, permission]);

  const requestPermission = async () => {
    if (typeof Notification === "undefined") return;
    const p = await Notification.requestPermission();
    setPermission(p);
  };

  return { pending, permission, requestPermission };
}
