/** Pure helpers for the visit tracker. No DOM access, so they are unit-tested directly. */

export const DEVICES = ["mobile", "tablet", "desktop"] as const;
export type Device = (typeof DEVICES)[number];

export const SECTIONS = ["home", "about", "reviews", "prices", "contact"] as const;
export type Section = (typeof SECTIONS)[number];

export const EVENTS = [
  "booking_open",
  "slot_pick",
  "booking_form",
  "booking_sent",
  "booking_error",
  "contact_sent",
  "phone_click",
  "map_click",
] as const;
export type SiteEvent = (typeof EVENTS)[number];

const KNOWN_HOSTS: [RegExp, string][] = [
  [/(^|\.)google\.[a-z.]+$/, "google"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
  [/(^|\.)(messenger|m\.me)(\.com)?$/, "messenger"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, "facebook"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)tiktok\.com$/, "tiktok"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "linkedin"],
  [/(^|\.)olx\.pl$/, "olx"],
];

export const slug = (raw: string): string =>
  raw
    .trim()
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

/** Where the visit came from. An explicit utm_source wins over ad click ids, then the referrer. */
export function classifySource(search: string, referrer: string, ownHost: string): string {
  const params = new URLSearchParams(search);
  const utm = slug(params.get("utm_source") ?? "");
  if (utm) return utm;
  if (params.has("gclid")) return "google-ads";

  let host = "";
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    /* empty or malformed referrer */
  }
  if (host && host !== ownHost) {
    const known = KNOWN_HOSTS.find(([re]) => re.test(host));
    return known ? known[1] : slug(host.replace(/^www\./, "")) || "direct";
  }
  return params.has("fbclid") ? "facebook" : "direct";
}

export const classifyDevice = (width: number, coarsePointer: boolean): Device => {
  if (width <= 600) return "mobile";
  return coarsePointer && width <= 1366 ? "tablet" : "desktop";
};

export const isBot = (userAgent: string): boolean =>
  /bot|crawl|spider|slurp|lighthouse|headless|preview|facebookexternalhit/i.test(userAgent);
