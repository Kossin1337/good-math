import type { AdminRepository, Unsubscribe } from "./repository";
import type { Booking, Client, LedgerEntry, NewClient, NewLedgerEntry, SlotReview } from "./types";
import { nextClientCode } from "./ledgerMath";

const KEY = "goodmath-admin-demo-v1";

interface Store {
  bookings: Booking[];
  clients: Client[];
  ledger: LedgerEntry[];
}

const uid = () => Math.random().toString(36).slice(2, 10);
const daysFromNow = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const isoAgo = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();

function seed(): Store {
  const clients: Client[] = [
    {
      id: "c1", code: "K-001", fullName: "Gabriela Wiśniewska", phone: "+48 512 345 678", email: "gabriela.w@example.com",
      address: "ul. Targowa 12/4, Warszawa", school: "Liceum", classSemester: "4", notes: "Matura rozszerzona, maj 2027. Woli lekcje po 17:00.", createdAt: isoAgo(24 * 60),
    },
    {
      id: "c2", code: "K-002", fullName: "Weronika Sadowska", phone: "+48 600 111 222", email: "weronika.s@example.com",
      address: "online", school: "Studia I", classSemester: "2", notes: "Ekonomia SGH, kolokwia z analizy.", createdAt: isoAgo(24 * 45),
    },
    {
      id: "c3", code: "K-003", fullName: "Mateusz Kowalczyk", phone: "+48 733 999 000", email: "mateusz.k@example.com",
      address: "ul. Chodecka 1 (na miejscu)", school: "Technikum", classSemester: "5", notes: "Płaci z góry za 4 lekcje.", createdAt: isoAgo(24 * 30),
    },
    {
      id: "c4", code: "K-004", fullName: "Zuzanna Baran", phone: "+48 501 222 333", email: "zuzanna.b@example.com",
      address: "online", school: "Szkola Podstawowa", classSemester: "8", notes: "Egzamin ósmoklasisty. Kontakt przez mamę: Anna Baran.", createdAt: isoAgo(24 * 12),
    },
  ];

  const L = (d: number, clientId: string, start: string, mins: number, price: number, paid: number, method: LedgerEntry["method"], note = ""): LedgerEntry => {
    const end = (() => { const [h, m] = start.split(":").map(Number); const t = h * 60 + m + mins; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; })();
    return { id: uid(), date: daysFromNow(d), clientId, start, end, price, paid, method, note, createdAt: new Date(Date.now() + d * 86400_000).toISOString() };
  };

  const ledger: LedgerEntry[] = [
    L(-28, "c1", "17:00", 90, 180, 180, "blik"),
    L(-21, "c1", "17:00", 90, 180, 0, "none", "zapłaci przy następnej"),
    L(-14, "c1", "17:00", 90, 180, 360, "blik", "za dwie lekcje"),
    L(-7, "c1", "17:00", 90, 180, 0, "none"),
    L(-26, "c2", "19:00", 60, 120, 120, "cash"),
    L(-19, "c2", "19:00", 60, 120, 120, "cash"),
    L(-5, "c2", "19:00", 120, 240, 200, "blik", "brakuje 40 zł"),
    L(-25, "c3", "15:00", 0, 0, 560, "transfer", "przedpłata 4 x 140"),
    L(-24, "c3", "15:00", 60, 140, 0, "none"),
    L(-17, "c3", "15:00", 60, 140, 0, "none"),
    L(-10, "c3", "15:00", 60, 140, 0, "none"),
    L(-3, "c3", "15:00", 60, 140, 0, "none"),
    L(-9, "c4", "16:00", 60, 80, 80, "cash", "pierwsza lekcja"),
    L(-2, "c4", "16:00", 60, 120, 0, "none"),
  ];

  const bookings: Booking[] = [
    {
      id: "b1", createdAt: isoAgo(1),
      contact: { fullName: "Jagoda Sowa", email: "jagoda.sowa@example.com", phone: "+48 575 010 203" },
      school: "Liceum", classSemester: "3", where: "online", additionalInfo: "Chciałabym zacząć od ciągów i funkcji wykładniczej.",
      slots: [
        { id: "s1", date: daysFromNow(2), start: "17:00", durationMinutes: 90, status: "requested" },
        { id: "s2", date: daysFromNow(9), start: "17:00", durationMinutes: 90, status: "requested" },
      ],
      clientId: null,
    },
    {
      id: "b2", createdAt: isoAgo(5),
      contact: { fullName: "Zuzanna Baran", email: "zuzanna.b@example.com", phone: "+48 501 222 333" },
      school: "Szkola Podstawowa", classSemester: "8", where: "onsite", additionalInfo: null,
      slots: [{ id: "s3", date: daysFromNow(3), start: "16:00", durationMinutes: 60, status: "requested" }],
      clientId: "c4",
    },
    {
      id: "b3", createdAt: isoAgo(30),
      contact: { fullName: "Jerzy Grabowski", email: "jerzy.g@example.com", phone: "+48 690 555 444" },
      school: "Liceum", classSemester: "4", where: "online", additionalInfo: "Matura podstawowa, powtórka całości.",
      slots: [
        { id: "s4", date: daysFromNow(1), start: "13:00", durationMinutes: 120, status: "approved" },
        { id: "s5", date: daysFromNow(4), start: "13:00", durationMinutes: 120, status: "proposed", proposed: { date: daysFromNow(5), start: "15:00" } },
      ],
      clientId: null,
    },
    {
      id: "b4", createdAt: isoAgo(72),
      contact: { fullName: "Oliwia Nowak", email: "oliwia.n@example.com", phone: "+48 511 777 888" },
      school: "Technikum", classSemester: "2", where: "online", additionalInfo: null,
      slots: [{ id: "s6", date: daysFromNow(-1), start: "20:00", durationMinutes: 60, status: "rejected" }],
      clientId: null,
    },
  ];

  return { bookings, clients, ledger };
}

export class DemoRepository implements AdminRepository {
  readonly kind = "demo" as const;
  private store: Store;
  private listeners = new Set<() => void>();

  constructor() {
    this.store = this.load() ?? seed();
    this.save();
  }

  private load(): Store | null {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as Store) : null;
    } catch {
      return null;
    }
  }
  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.store));
    } catch {
      /* private mode etc. */
    }
  }
  private emit() {
    this.save();
    this.listeners.forEach((l) => l());
  }
  private sub<T>(pick: () => T[], cb: (rows: T[]) => void): Unsubscribe {
    const push = () => cb(pick().map((r) => ({ ...r })));
    this.listeners.add(push);
    queueMicrotask(push);
    return () => this.listeners.delete(push);
  }

  /** Clears local sample data (used by the "reset demo" button). */
  reset() {
    this.store = seed();
    this.emit();
  }

  subscribeBookings(cb: (rows: Booking[]) => void) {
    return this.sub(() => this.store.bookings, cb);
  }
  subscribeClients(cb: (rows: Client[]) => void) {
    return this.sub(() => this.store.clients, cb);
  }
  subscribeLedger(cb: (rows: LedgerEntry[]) => void) {
    return this.sub(() => this.store.ledger, cb);
  }

  async reviewSlot(bookingId: string, slotId: string, review: SlotReview) {
    const b = this.store.bookings.find((x) => x.id === bookingId);
    if (!b) return;
    b.slots = b.slots.map((s) => (s.id === slotId ? { ...s, ...review } : s));
    this.emit();
  }
  async linkBookingClient(bookingId: string, clientId: string) {
    const b = this.store.bookings.find((x) => x.id === bookingId);
    if (b) b.clientId = clientId;
    this.emit();
  }
  async addClient(input: NewClient) {
    const c: Client = { ...input, id: uid(), code: nextClientCode(this.store.clients), createdAt: new Date().toISOString() };
    this.store.clients.push(c);
    this.emit();
    return c;
  }
  async updateClient(id: string, patch: Partial<NewClient>) {
    this.store.clients = this.store.clients.map((c) => (c.id === id ? { ...c, ...patch } : c));
    this.emit();
  }
  async addLedgerEntry(input: NewLedgerEntry) {
    const e: LedgerEntry = { ...input, id: uid(), createdAt: new Date().toISOString() };
    this.store.ledger.push(e);
    this.emit();
    return e;
  }
  async updateLedgerEntry(id: string, patch: Partial<NewLedgerEntry>) {
    this.store.ledger = this.store.ledger.map((e) => (e.id === id ? { ...e, ...patch } : e));
    this.emit();
  }
  async deleteLedgerEntry(id: string) {
    this.store.ledger = this.store.ledger.filter((e) => e.id !== id);
    this.emit();
  }
}
