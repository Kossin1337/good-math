import type { Device, Section, SiteEvent } from "../../analytics/classify";

/** Shared types for the owner panel. Dates are "YYYY-MM-DD", times "HH:MM" (Europe/Warsaw). */

export type SlotStatus = "requested" | "approved" | "rejected" | "proposed";

export interface BookingSlot {
  id: string;
  date: string;
  start: string;
  durationMinutes: number;
  status: SlotStatus;
  proposed?: { date: string; start: string } | null;
  decidedAt?: string | null; // ISO, when the owner last acted on the slot
}

/** One anonymous page visit, written by src/analytics/tracker.ts. */
export interface Visit {
  id: string;
  startedAt: string; // ISO
  device: Device;
  source: string;
  sections: Section[];
  events: SiteEvent[];
  seconds: number;
}

export interface Booking {
  id: string;
  createdAt: string; // ISO
  contact: { fullName: string; email: string; phone: string };
  school: string;
  classSemester: string;
  where: "online" | "onsite" | string;
  additionalInfo: string | null;
  slots: BookingSlot[];
  clientId: string | null;
}

export interface Client {
  id: string;
  code: string; // short public code shown in tables, e.g. K-007
  fullName: string;
  phone: string;
  email: string;
  address: string;
  school: string;
  classSemester: string;
  notes: string;
  createdAt: string;
}

export type PaymentMethod = "cash" | "blik" | "transfer" | "none";

export interface LedgerEntry {
  id: string;
  date: string;
  clientId: string;
  start: string;
  end: string;
  price: number; // what the lesson costs (charge)
  paid: number; // what was paid with this entry
  method: PaymentMethod;
  note: string;
  createdAt: string;
}

export type SlotReview = Pick<BookingSlot, "status" | "proposed">;

export type NewClient = Omit<Client, "id" | "code" | "createdAt">;
export type NewLedgerEntry = Omit<LedgerEntry, "id" | "createdAt">;

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: "Gotówka",
  blik: "BLIK",
  transfer: "Przelew",
  none: "Nieopłacone",
};

export const STATUS_LABELS: Record<SlotStatus, string> = {
  requested: "Nowe",
  approved: "Zaakceptowane",
  rejected: "Odrzucone",
  proposed: "Zaproponowano",
};
