import { describe, expect, it } from "vitest";
import { addDays, addMonths, daysBetween, toWarsaw, weekday } from "./dates";
import { attentionItems, businessStats, isComparable, makeBuckets, makePeriod, median, sumByBucket, upcomingLessons, webStats } from "./stats";
import type { Booking, Client, LedgerEntry, Visit } from "./types";

const visit = (p: Partial<Visit>): Visit => ({
  id: Math.random().toString(36), startedAt: "2026-06-10T10:00:00Z", device: "mobile", source: "direct", sections: ["home"], events: [], seconds: 0, ...p,
});
const entry = (p: Partial<LedgerEntry>): LedgerEntry => ({
  id: Math.random().toString(36), date: "2026-06-10", clientId: "a", start: "17:00", end: "18:00", price: 120, paid: 120, method: "blik", note: "", createdAt: "", ...p,
});
const booking = (p: Partial<Booking>): Booking => ({
  id: Math.random().toString(36), createdAt: "2026-06-10T10:00:00Z", contact: { fullName: "X", email: "", phone: "" }, school: "Liceum",
  classSemester: "1", where: "online", additionalInfo: null, slots: [], clientId: null, ...p,
});
const client = (id: string) => ({ id, fullName: id }) as Client;

describe("dates", () => {
  it("converts to Warsaw across midnight and both DST offsets", () => {
    expect(toWarsaw("2026-06-10T22:30:00Z")).toEqual({ date: "2026-06-11", hour: 0 }); // CEST
    expect(toWarsaw("2026-01-10T22:30:00Z")).toEqual({ date: "2026-01-10", hour: 23 }); // CET
  });
  it("does calendar maths over DST, month ends and leap years", () => {
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
    expect(addMonths("2026-03-31", -1)).toBe("2026-02-28");
    expect(addMonths("2028-02-29", -12)).toBe("2027-02-28");
    expect(weekday("2026-06-08")).toBe(0); // Monday
  });
});

describe("periods", () => {
  it("compares equal, adjacent, non-overlapping spans", () => {
    for (const k of ["7d", "28d", "12w"] as const) {
      const p = makePeriod(k, "2026-06-10");
      expect(daysBetween(p.previous.from, p.previous.to)).toBe(daysBetween(p.current.from, p.current.to));
      expect(addDays(p.previous.to, 1)).toBe(p.current.from);
      expect(p.current.to).toBe("2026-06-10");
    }
    const y = makePeriod("12m", "2026-06-10");
    expect(y.current).toEqual({ from: "2025-07-01", to: "2026-06-10" });
    expect(y.previous).toEqual({ from: "2024-07-01", to: "2025-06-10" });
  });
  it("compares only when history covers the previous period", () => {
    const p = makePeriod("28d", "2026-06-28"); // previous: 4–31 May
    expect(isComparable([], p)).toBe(false);
    expect(isComparable(["2026-06-01", "2026-05-20"], p)).toBe(false);
    expect(isComparable(["2026-06-01", "2026-05-06"], p)).toBe(true);
    expect(isComparable(["2025-01-01"], p)).toBe(true);
  });
  it("buckets cover the range exactly once", () => {
    const y = makePeriod("12m", "2026-06-10");
    const b = makeBuckets(y.current, "month");
    expect(b).toHaveLength(12);
    expect(b[0]).toMatchObject({ from: "2025-07-01", to: "2025-07-31" });
    expect(b[11]).toMatchObject({ from: "2026-06-01", to: "2026-06-10" });
    expect(makeBuckets(makePeriod("12w", "2026-06-10").current, "week")).toHaveLength(12);
    expect(sumByBucket(["2025-07-31", "2025-08-01", "2024-01-01"], b, (d) => d, () => 1).slice(0, 2)).toEqual([1, 1]);
  });
});

describe("webStats", () => {
  const range = { from: "2026-06-01", to: "2026-06-30" };
  it("counts the funnel cumulatively and never widens", () => {
    const s = webStats(
      [visit({}), visit({ events: ["booking_open"] }), visit({ events: ["booking_sent"] }), visit({ startedAt: "2026-05-01T10:00:00Z" })],
      range
    );
    expect(s.funnel.map((f) => f.count)).toEqual([3, 2, 1, 1, 1]);
    expect(s.leadRate).toBeCloseTo(1 / 3);
  });
  it("attributes leads to sources once per visit", () => {
    const s = webStats([visit({ source: "olx", events: ["booking_sent", "contact_sent"] }), visit({ source: "olx" }), visit({ source: "google" })], range);
    expect(s.sources[0]).toEqual({ source: "olx", visits: 2, engaged: 1, leads: 1 });
    expect(s.leads).toBe(1);
  });
  it("places visits in Warsaw weekday and hour blocks", () => {
    const s = webStats([visit({ startedAt: "2026-06-07T22:30:00Z" })], range); // Monday 00:30 in Warsaw
    expect(s.heat[0][0]).toBe(1);
  });
  it("is calm about no data", () => {
    const s = webStats([], range);
    expect([s.leadRate, s.medianSeconds, s.engagedRate]).toEqual([null, null, null]);
  });
});

describe("businessStats", () => {
  const p = makePeriod("28d", "2026-06-28"); // 1–28 June vs 4–31 May
  it("sums money, hours, retention and new clients", () => {
    const s = businessStats(
      [
        entry({ clientId: "a", date: "2026-05-10" }),
        entry({ clientId: "b", date: "2026-05-10" }),
        entry({ clientId: "a", start: "17:30", end: "19:00", price: 180, paid: 0, method: "none" }),
        entry({ clientId: "c", price: 0, paid: 500, method: "transfer", start: "10:00", end: "10:00" }), // payment only
        entry({ clientId: "d", price: 80, paid: 80, method: "cash" }),
      ],
      [],
      p
    );
    expect(s.cur).toMatchObject({ lessons: 2, hours: 2.5, charged: 260, collected: 580, hourly: 104 });
    expect(s.retention).toEqual({ returned: 1, of: 2, rate: 0.5 });
    expect(s.newClients).toBe(1); // d; a is older, c has not had a lesson
    expect(s.topClients.map((c) => c.clientId)).toEqual(["a", "d"]);
    const wed = s.heat[2]; // 10 June 2026; column 0 = 08:00
    expect([wed[9], wed[10]]).toEqual([1.5, 1]); // 17–18: 0.5 h + 1 h, 18–19: 1 h
  });
  it("measures acceptance, response and lead time", () => {
    const slot = { id: "s", start: "17:00", durationMinutes: 60 };
    const s = businessStats(
      [],
      [
        booking({
          slots: [
            { ...slot, date: "2026-06-14", status: "approved", decidedAt: "2026-06-10T12:00:00Z" },
            { ...slot, date: "2026-06-12", status: "rejected", decidedAt: "2026-06-10T16:00:00Z" },
            { ...slot, date: "2026-06-13", status: "requested" },
          ],
        }),
      ],
      p
    );
    expect(s.acceptance).toEqual({ approved: 1, decided: 2 });
    expect(s.responseHours).toBe(4);
    expect(s.leadDays).toBe(3);
  });
  it("median", () => expect([median([]), median([3, 1, 2]), median([1, 2])]).toEqual([null, 2, 1.5]));
});

describe("dashboard", () => {
  const today = "2026-06-28";
  const slot = { id: "s", start: "17:00", durationMinutes: 60 };
  it("lists what needs the owner's attention", () => {
    const items = attentionItems(
      [booking({ createdAt: "2026-06-25T10:00:00Z", slots: [{ ...slot, date: "2026-07-01", status: "requested" }] })],
      ["debtor", "low", "gone", "former", "ok"].map(client),
      [
        entry({ clientId: "debtor", date: "2026-06-20", paid: 0 }),
        entry({ clientId: "low", date: "2026-06-20", paid: 200 }),
        entry({ clientId: "gone", date: "2026-06-01" }),
        entry({ clientId: "former", date: "2025-06-01" }),
        entry({ clientId: "ok", date: "2026-06-20" }),
      ],
      today,
      new Date("2026-06-28T12:00:00Z")
    );
    expect(items).toEqual([
      { kind: "pending", count: 1, days: 3 },
      { kind: "debt", clientId: "debtor", amount: 120, days: 8 },
      { kind: "prepaid", clientId: "low", amount: 80 },
      { kind: "inactive", clientId: "gone", days: 27 },
    ]);
  });
  it("lists approved lessons for the next 7 days in order", () => {
    const b = booking({
      slots: [
        { ...slot, id: "2", date: "2026-06-30", status: "approved" },
        { ...slot, id: "1", date: today, status: "approved" },
        { ...slot, id: "3", date: "2026-07-05", status: "approved" },
        { ...slot, id: "4", date: today, status: "rejected" },
      ],
    });
    expect(upcomingLessons([b], today).map((u) => u.slot.id)).toEqual(["1", "2"]);
  });
});
