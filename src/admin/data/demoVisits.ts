import type { Device, Section, SiteEvent } from "../../analytics/classify";
import { addDays, daysBetween, weekday } from "./dates";
import type { Visit } from "./types";

/** Small seeded generator: the same day always produces the same sample visits. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T,>(r: number, weighted: [T, number][]): T => {
  let acc = 0;
  for (const [v, w] of weighted) if (r < (acc += w)) return v;
  return weighted[weighted.length - 1][0];
};

const SOURCES: [string, number][] = [
  ["google", 0.44], ["direct", 0.2], ["facebook", 0.13], ["instagram", 0.1], ["olx", 0.07], ["ulotka", 0.04], ["bing", 0.02],
];
const DEVICES: [Device, number][] = [["mobile", 0.68], ["desktop", 0.27], ["tablet", 0.05]];
const HOURS: [number, number][] = [
  [1, 0.02], [7, 0.04], [9, 0.07], [11, 0.09], [13, 0.1], [15, 0.14], [17, 0.17], [19, 0.18], [21, 0.14], [23, 0.05],
];

export function demoVisits(from: string, now = new Date()): Visit[] {
  const today = now.toISOString().slice(0, 10);
  const out: Visit[] = [];
  for (let day = from; day <= today; day = addDays(day, 1)) {
    const age = daysBetween(day, today);
    const r = rng(Number(day.replace(/-/g, "")));
    const season = [1.15, 1.1, 1, 1, 0.8, 0.7, 1.2][weekday(day)];
    const n = Math.round((22 * Math.max(0.35, 1 - age / 900) * season) * (0.7 + r() * 0.6));
    for (let i = 0; i < n; i++) {
      const source = pick(r(), SOURCES);
      const device = pick(r(), DEVICES);
      const hour = pick(r(), HOURS);
      const startedAt = new Date(`${day}T${String(hour).padStart(2, "0")}:${String(Math.floor(r() * 60)).padStart(2, "0")}:00Z`);
      const depth = r();
      const sections: Section[] = ["home"];
      if (depth > 0.28) sections.push("about");
      if (depth > 0.42) sections.push("reviews");
      if (depth > 0.5) sections.push("prices");
      if (depth > 0.72) sections.push("contact");
      const events: SiteEvent[] = [];
      const intent = source === "ulotka" || source === "olx" ? 1.5 : source === "instagram" ? 0.6 : 1;
      if (depth > 0.35 && r() < 0.24 * intent) {
        events.push("booking_open");
        if (r() < 0.62) events.push("slot_pick");
        if (events.includes("slot_pick") && r() < 0.68) events.push("booking_form");
        if (events.includes("booking_form") && r() < (device === "mobile" ? 0.5 : 0.7)) events.push("booking_sent");
      }
      if (depth > 0.8 && r() < 0.07) events.push("contact_sent");
      if (r() < 0.035) events.push("phone_click");
      if (r() < 0.02) events.push("map_click");
      const seconds = depth < 0.28 ? Math.floor(r() * 14) : Math.floor(15 + r() * r() * 420);
      if (startedAt <= now) out.push({ id: `${day}-${i}`, startedAt: startedAt.toISOString(), device, source, sections, events, seconds });
    }
  }
  return out;
}
