import { describe, expect, it } from "vitest";
import { clipToDay, dayCells, makeSlot, overlaps, slotInterval, WORKING_HOURS } from "./schedule";

const starts = (duration: number, busy: { start: string; end: string }[] = [], hours = { start: 13, end: 20 }) =>
  dayCells(hours, duration, busy).filter((c) => c.canStart).map((c) => c.start);

describe("dayCells", () => {
  it("never lets a lesson run past closing time", () => {
    expect(starts(120).slice(-1)[0]).toBe("18:00");
    expect(starts(60).slice(-1)[0]).toBe("19:00");
  });
  it("never lets a lesson run into a busy time, but allows back-to-back", () => {
    const s = starts(90, [{ start: "15:00", end: "16:00" }]);
    expect(s).toContain("13:30"); // ends 15:00
    expect(s).not.toContain("14:00");
    expect(s).not.toContain("15:30");
    expect(s).toContain("16:00");
  });
  it("blocks half hours touched by an off-grid event", () => {
    const cells = dayCells({ start: 13, end: 15 }, 30, [{ start: "13:45", end: "14:10" }]);
    expect(cells.map((c) => c.free)).toEqual([true, false, false, true]);
  });
  it("is empty when closed", () => expect(dayCells(WORKING_HOURS[6], 60, [])).toEqual([]));
});

describe("clipToDay", () => {
  const day = "2027-01-08";
  it("treats all-day and multi-day events as a busy day", () => {
    expect(clipToDay({ start: "2027-01-07T23:00:00Z", end: "2027-01-08T23:00:00Z" }, day)).toEqual({ start: "00:00", end: "24:00" });
    expect(clipToDay({ start: "2027-01-01T10:00:00Z", end: "2027-01-20T10:00:00Z" }, day)).toEqual({ start: "00:00", end: "24:00" });
    expect(starts(60, [{ start: "00:00", end: "24:00" }])).toEqual([]);
  });
  it("clips overnight events and ignores other days", () => {
    expect(clipToDay({ start: "2027-01-08T19:00:00Z", end: "2027-01-09T01:00:00Z" }, day)).toEqual({ start: "20:00", end: "24:00" });
    expect(clipToDay({ start: "2027-01-09T10:00:00Z", end: "2027-01-09T11:00:00Z" }, day)).toBeNull();
    expect(clipToDay({ start: "2027-01-07T20:00:00Z", end: "2027-01-07T23:00:00Z" }, day)).toBeNull(); // ends at midnight
  });
  it("uses summer time in summer", () => {
    expect(clipToDay({ start: "2027-07-01T15:00:00Z", end: "2027-07-01T16:00:00Z" }, "2027-07-01")).toEqual({ start: "17:00", end: "18:00" });
  });
});

it("makeSlot keeps the calendar day and time", () => {
  const s = makeSlot(new Date(2027, 0, 8), "13:30", 90);
  expect(s).toMatchObject({ id: "2027-01-08T13:30", dateISO: "2027-01-08", startHour: 13, startMinute: 30 });
  expect(slotInterval(s)).toEqual({ start: "13:30", end: "15:00" });
  expect(overlaps(slotInterval(s), { start: "15:00", end: "16:00" })).toBe(false);
});
