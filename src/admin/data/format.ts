const pln = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 2 });

export const formatMoney = (n: number) => pln.format(n);

export const formatDate = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
};

export const weekdayShort = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("pl-PL", { weekday: "short" });

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" });

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const monthKey = (dateISO: string) => dateISO.slice(0, 7);

export const monthLabel = (key: string) =>
  new Date(`${key}-01T12:00:00`).toLocaleDateString("pl-PL", { month: "long", year: "numeric" });

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

const num = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 1 });
export const formatNumber = (n: number) => num.format(n);

/** Whole złoty, for tiles and axes. */
export const formatZl = (n: number) => `${Math.round(n).toLocaleString("pl-PL")} zł`;

export const formatPercent = (r: number | null) => (r === null ? "—" : `${num.format(r * 100)}%`);

/** Polish plural: 1 wizyta, 2 wizyty, 5 wizyt, 22 wizyty. */
export const plural = (n: number, one: string, few: string, many: string) => {
  const t = n % 10;
  const h = n % 100;
  const form = n === 1 ? one : Number.isInteger(n) && t >= 2 && t <= 4 && !(h >= 12 && h <= 14) ? few : many;
  return `${num.format(n)} ${form}`;
};

export const formatSeconds = (s: number | null) => {
  if (s === null) return "—";
  const r = Math.round(s);
  return r < 60 ? `${r} s` : `${Math.floor(r / 60)} min ${r % 60} s`;
};

export const formatHours = (h: number | null) => {
  if (h === null) return "—";
  if (h < 1) return `${Math.round(h * 60)} min`;
  return h < 48 ? `${num.format(h)} h` : plural(Math.round(h / 24), "dzień", "dni", "dni");
};

/** 05.01 */
export const shortDate = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;

export const shortMonth = (iso: string) => new Date(`${iso.slice(0, 7)}-01T12:00:00`).toLocaleDateString("pl-PL", { month: "short" });
