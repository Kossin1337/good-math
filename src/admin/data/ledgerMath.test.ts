import { describe, expect, it } from "vitest";
import {
  addMinutes,
  clientBalances,
  initials,
  minutesBetween,
  nextClientCode,
  priceFor,
  summarize,
  withRunningBalance,
} from "./ledgerMath";
import type { LedgerEntry } from "./types";

const entry = (p: Partial<LedgerEntry>): LedgerEntry => ({
  id: p.id ?? Math.random().toString(36).slice(2),
  date: "2026-01-10",
  clientId: "a",
  start: "12:00",
  end: "13:00",
  price: 120,
  paid: 0,
  method: "none",
  note: "",
  createdAt: "2026-01-10T10:00:00.000Z",
  ...p,
});

describe("running balance", () => {
  it("is payments minus charges per client, in date order", () => {
    const rows = withRunningBalance([
      entry({ id: "3", date: "2026-01-12", price: 120, paid: 120, method: "cash" }),
      entry({ id: "1", date: "2026-01-05", price: 120, paid: 0 }),
      entry({ id: "2", date: "2026-01-07", price: 0, paid: 600, method: "blik" }),
      entry({ id: "b1", clientId: "b", date: "2026-01-06", price: 180, paid: 100, method: "blik" }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(["1", "b1", "2", "3"]);
    expect(rows.find((r) => r.id === "1")!.balanceAfter).toBe(-120);
    expect(rows.find((r) => r.id === "2")!.balanceAfter).toBe(480);
    expect(rows.find((r) => r.id === "3")!.balanceAfter).toBe(480);
    expect(rows.find((r) => r.id === "b1")!.balanceAfter).toBe(-80);
  });

  it("keeps same-day rows in creation order", () => {
    const rows = withRunningBalance([
      entry({ id: "late", createdAt: "2026-01-10T12:00:00.000Z", price: 0, paid: 50 }),
      entry({ id: "early", createdAt: "2026-01-10T09:00:00.000Z", price: 100, paid: 0 }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(["early", "late"]);
    expect(rows[1].balanceAfter).toBe(-50);
  });

  it("summarises totals, methods and outstanding debt", () => {
    const entries = [
      entry({ clientId: "a", price: 120, paid: 120, method: "cash" }),
      entry({ clientId: "a", price: 120, paid: 0 }),
      entry({ clientId: "b", price: 0, paid: 300, method: "blik" }),
      entry({ clientId: "b", price: 140, paid: 0 }),
    ];
    const s = summarize(entries);
    expect(s.charged).toBe(380);
    expect(s.collected).toBe(420);
    expect(s.byMethod.cash).toBe(120);
    expect(s.byMethod.blik).toBe(300);
    expect(s.outstanding).toBe(120); // client a owes 120
    expect(s.credit).toBe(160); // client b prepaid 160
    expect(s.lessons).toBe(3);
    expect(clientBalances(entries).get("b")).toBe(160);
  });
});

describe("filtered summary", () => {
  it("does not turn a prepaid client into a debtor when only one month is shown", () => {
    const all = [
      entry({ date: "2026-01-02", price: 0, paid: 280, method: "transfer" }),
      entry({ date: "2026-02-02", price: 140, paid: 0 }),
    ];
    const february = all.filter((e) => e.date.startsWith("2026-02"));
    const s = summarize(february, all);
    expect(s.charged).toBe(140);
    expect(s.outstanding).toBe(0);
    expect(s.credit).toBe(140);
  });
});

describe("helpers", () => {
  it("time math", () => {
    expect(minutesBetween("12:00", "13:30")).toBe(90);
    expect(addMinutes("12:30", 90)).toBe("14:00");
    expect(priceFor(90, 120)).toBe(180);
    expect(priceFor(60, 140)).toBe(140);
  });
  it("initials and codes", () => {
    expect(initials("Gabriela Wiśniewska")).toBe("GW");
    expect(initials("  jan ")).toBe("J");
    expect(nextClientCode([])).toBe("K-001");
    expect(
      nextClientCode([
        { code: "K-002" } as never,
        { code: "K-010" } as never,
      ])
    ).toBe("K-011");
  });
});
