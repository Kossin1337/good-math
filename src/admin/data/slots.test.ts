import { describe, expect, it } from "vitest";
import { replyText } from "./messages";
import { findConflicts, slotTime } from "./slots";
import type { Booking, BookingSlot } from "./types";

const slot = (p: Partial<BookingSlot> = {}): BookingSlot => ({ id: "s", date: "2027-01-08", start: "17:00", durationMinutes: 60, status: "requested", proposed: null, ...p });
const booking = (name: string, ...slots: BookingSlot[]) => ({ id: name, contact: { fullName: name, email: "", phone: "" }, where: "online", slots }) as unknown as Booking;

describe("slotTime", () => {
  const proposed = { date: "2027-01-09", start: "09:15" };
  it("keeps the agreed new hour after acceptance", () => {
    expect(slotTime(slot({ status: "proposed", proposed }))).toEqual(proposed);
    expect(slotTime(slot({ status: "approved", proposed }))).toEqual(proposed);
    expect(slotTime(slot({ status: "approved" }))).toEqual({ date: "2027-01-08", start: "17:00" });
    expect(slotTime(slot({ status: "rejected", proposed }))).toEqual({ date: "2027-01-08", start: "17:00" });
  });
});

describe("findConflicts", () => {
  it("finds overlaps at the effective time, ignoring rejected and back-to-back slots", () => {
    const mine = slot();
    const rows = [
      booking("Me", mine),
      booking("Overlap", slot({ start: "17:30", status: "approved" })),
      booking("Next", slot({ start: "18:00" })),
      booking("Gone", slot({ status: "rejected" })),
      booking("Moved away", slot({ status: "proposed", proposed: { date: "2027-01-08", start: "20:00" } })),
      booking("Moved here", slot({ start: "12:00", status: "approved", proposed: { date: "2027-01-08", start: "16:30" } })),
    ];
    expect(findConflicts(mine, rows).map((c) => c.name)).toEqual(["Overlap", "Moved here"]);
  });
});

describe("replyText", () => {
  it("quotes the right time for each decision", () => {
    const b = booking("Jagoda Sowa");
    const proposed = { date: "2027-01-09", start: "09:15" };
    expect(replyText(b, slot())).toBeNull();
    expect(replyText(b, slot({ status: "approved", proposed }))).toContain("09:15–10:15, online");
    expect(replyText(b, slot({ status: "proposed", proposed }))).toMatch(/08\.01\.2027.*17:00 jest zajęty.*09\.01\.2027.*09:15/);
    expect(replyText(b, slot({ status: "rejected" }))).toContain("08.01.2027");
  });
});
