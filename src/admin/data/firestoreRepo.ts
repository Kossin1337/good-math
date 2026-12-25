import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type DocumentData,
  type Firestore,
  type QueryDocumentSnapshot,
  type Timestamp,
} from "firebase/firestore";
import type { AdminRepository } from "./repository";
import type { Booking, BookingSlot, Client, LedgerEntry, NewClient, NewLedgerEntry, SlotReview } from "./types";
import { nextClientCode } from "./ledgerMath";

/**
 * Collections:
 *  - meetings  : written by the public booking form (CalendarForm). The panel adds a
 *                `review` map keyed by slot id and a `clientId`, never rewriting `slots`.
 *  - clients   : owner-managed client cards.
 *  - ledger    : owner-managed accounting entries.
 */
const toISO = (v: unknown): string => {
  const ts = v as Timestamp | undefined;
  if (ts && typeof ts.toDate === "function") return ts.toDate().toISOString();
  if (typeof v === "string") return v;
  return new Date(0).toISOString();
};

/** legacy slot.startTime looks like "2026-01-05 / 17:00:00" */
const parseStartTime = (startTime: string): { date: string; start: string } => {
  const m = /(\d{4}-\d{2}-\d{2}).*?(\d{2}:\d{2})/.exec(startTime ?? "");
  return { date: m?.[1] ?? "", start: m?.[2] ?? "" };
};

function mapBooking(d: QueryDocumentSnapshot<DocumentData>): Booking {
  const data = d.data();
  const review = (data.review ?? {}) as Record<string, SlotReview>;
  const slots: BookingSlot[] = ((data.slots ?? []) as DocumentData[]).map((s, i) => {
    const { date, start } = parseStartTime(String(s.startTime ?? ""));
    const id = String(s.id ?? `${date}T${start}-${i}`);
    const r = review[id];
    return {
      id,
      date,
      start,
      durationMinutes: Number(s.durationMinutes ?? 60),
      status: r?.status ?? "requested",
      proposed: r?.proposed ?? null,
    };
  });
  const info = (data.info ?? {}) as DocumentData;
  return {
    id: d.id,
    createdAt: toISO(data.createdAt),
    contact: {
      fullName: String(info.fullName ?? ""),
      email: String(info.email ?? ""),
      phone: String(info.phone ?? ""),
    },
    school: String(info.school ?? ""),
    classSemester: String(info.classSemester ?? ""),
    where: String(data.where ?? ""),
    additionalInfo: info.additionalInfo ?? null,
    slots,
    clientId: (data.clientId as string | undefined) ?? null,
  };
}

const mapClient = (d: QueryDocumentSnapshot<DocumentData>): Client => {
  const x = d.data();
  return {
    id: d.id,
    code: String(x.code ?? ""),
    fullName: String(x.fullName ?? ""),
    phone: String(x.phone ?? ""),
    email: String(x.email ?? ""),
    address: String(x.address ?? ""),
    school: String(x.school ?? ""),
    classSemester: String(x.classSemester ?? ""),
    notes: String(x.notes ?? ""),
    createdAt: toISO(x.createdAt),
  };
};

const mapLedger = (d: QueryDocumentSnapshot<DocumentData>): LedgerEntry => {
  const x = d.data();
  return {
    id: d.id,
    date: String(x.date ?? ""),
    clientId: String(x.clientId ?? ""),
    start: String(x.start ?? ""),
    end: String(x.end ?? ""),
    price: Number(x.price ?? 0),
    paid: Number(x.paid ?? 0),
    method: (x.method as LedgerEntry["method"]) ?? "none",
    note: String(x.note ?? ""),
    createdAt: toISO(x.createdAt),
  };
};

export class FirestoreRepository implements AdminRepository {
  readonly kind = "firestore" as const;
  private db: Firestore;
  constructor(db: Firestore) {
    this.db = db;
  }

  subscribeBookings(cb: (rows: Booking[]) => void) {
    const q = query(collection(this.db, "meetings"), orderBy("createdAt", "desc"));
    return onSnapshot(q, (snap) => cb(snap.docs.map(mapBooking)), (err) => console.error("meetings", err));
  }
  subscribeClients(cb: (rows: Client[]) => void) {
    const q = query(collection(this.db, "clients"), orderBy("code"));
    return onSnapshot(q, (snap) => cb(snap.docs.map(mapClient)), (err) => console.error("clients", err));
  }
  subscribeLedger(cb: (rows: LedgerEntry[]) => void) {
    const q = query(collection(this.db, "ledger"), orderBy("date"));
    return onSnapshot(q, (snap) => cb(snap.docs.map(mapLedger)), (err) => console.error("ledger", err));
  }

  async reviewSlot(bookingId: string, slotId: string, review: SlotReview) {
    await updateDoc(doc(this.db, "meetings", bookingId), {
      [`review.${slotId}`]: { ...review, decidedAt: serverTimestamp() },
    });
  }
  async linkBookingClient(bookingId: string, clientId: string) {
    await updateDoc(doc(this.db, "meetings", bookingId), { clientId });
  }
  async addClient(input: NewClient) {
    const existing = (await getDocs(collection(this.db, "clients"))).docs.map(mapClient);
    const code = nextClientCode(existing);
    const ref = await addDoc(collection(this.db, "clients"), { ...input, code, createdAt: serverTimestamp() });
    return { ...input, id: ref.id, code, createdAt: new Date().toISOString() };
  }
  async updateClient(id: string, patch: Partial<NewClient>) {
    await updateDoc(doc(this.db, "clients", id), patch);
  }
  async addLedgerEntry(input: NewLedgerEntry) {
    const ref = await addDoc(collection(this.db, "ledger"), { ...input, createdAt: serverTimestamp() });
    return { ...input, id: ref.id, createdAt: new Date().toISOString() };
  }
  async updateLedgerEntry(id: string, patch: Partial<NewLedgerEntry>) {
    await updateDoc(doc(this.db, "ledger", id), patch);
  }
  async deleteLedgerEntry(id: string) {
    await deleteDoc(doc(this.db, "ledger", id));
  }
}
