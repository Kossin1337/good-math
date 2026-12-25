import { todayISO } from "./format";
import type { PaymentMethod } from "./types";

/** Form state for a ledger entry (strings for the numeric inputs so typing feels natural). */
export interface EntryDraft {
  clientId: string;
  date: string;
  start: string;
  durationMinutes: number;
  rate: number;
  price: string;
  paid: string;
  method: PaymentMethod;
  note: string;
}

export const emptyDraft = (clientId = ""): EntryDraft => ({
  clientId,
  date: todayISO(),
  start: "17:00",
  durationMinutes: 60,
  rate: 120,
  price: "120",
  paid: "0",
  method: "none",
  note: "",
});
