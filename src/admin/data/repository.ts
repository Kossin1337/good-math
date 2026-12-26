import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { TimeHold } from "./slots";
import type { Booking, Client, LedgerEntry, NewClient, NewLedgerEntry, SlotReview, Visit } from "./types";

export type Unsubscribe = () => void;

export interface VisitsResult {
  rows: Visit[];
  /** True when the read limit was hit and older visits are missing. */
  truncated: boolean;
}

export interface AdminRepository {
  readonly kind: "demo" | "firestore";
  subscribeBookings(cb: (rows: Booking[]) => void): Unsubscribe;
  subscribeClients(cb: (rows: Client[]) => void): Unsubscribe;
  subscribeLedger(cb: (rows: LedgerEntry[]) => void): Unsubscribe;

  /** Visits since the start of `from` (YYYY-MM-DD). Fetched once, not live, to keep Firestore reads low. */
  fetchVisits(from: string): Promise<VisitsResult>;

  /** Saves the decision and, in the same step, blocks (`hold`) or frees (null) the time on the public calendar. */
  reviewSlot(bookingId: string, slotId: string, review: SlotReview, hold: TimeHold | null): Promise<void>;
  linkBookingClient(bookingId: string, clientId: string): Promise<void>;

  addClient(input: NewClient): Promise<Client>;
  updateClient(id: string, patch: Partial<NewClient>): Promise<void>;

  addLedgerEntry(input: NewLedgerEntry): Promise<LedgerEntry>;
  updateLedgerEntry(id: string, patch: Partial<NewLedgerEntry>): Promise<void>;
  deleteLedgerEntry(id: string): Promise<void>;
}

export const RepositoryContext = createContext<AdminRepository | null>(null);

export const useRepository = (): AdminRepository => {
  const repo = useContext(RepositoryContext);
  if (!repo) throw new Error("RepositoryContext missing");
  return repo;
};

function useSubscription<T>(subscribe: (cb: (rows: T[]) => void) => Unsubscribe): { rows: T[]; loading: boolean } {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    const off = subscribe((r) => {
      setRows(r);
      setLoading(false);
    });
    return off;
  }, [subscribe]);
  return { rows, loading };
}

export const useBookings = () => {
  const repo = useRepository();
  const sub = useCallback((cb: (rows: Booking[]) => void) => repo.subscribeBookings(cb), [repo]);
  return useSubscription<Booking>(sub);
};
export const useClients = () => {
  const repo = useRepository();
  const sub = useCallback((cb: (rows: Client[]) => void) => repo.subscribeClients(cb), [repo]);
  return useSubscription<Client>(sub);
};
export const useLedger = () => {
  const repo = useRepository();
  const sub = useCallback((cb: (rows: LedgerEntry[]) => void) => repo.subscribeLedger(cb), [repo]);
  return useSubscription<LedgerEntry>(sub);
};

/** Keeps the previous rows on screen while a wider range loads. */
export function useVisits(from: string) {
  const repo = useRepository();
  const [state, setState] = useState<VisitsResult & { loading: boolean; error: boolean }>({
    rows: [],
    truncated: false,
    loading: true,
    error: false,
  });
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: false }));
    repo.fetchVisits(from).then(
      (r) => live && setState({ ...r, loading: false, error: false }),
      (err) => {
        console.error("visits", err);
        if (live) setState((s) => ({ ...s, loading: false, error: true }));
      }
    );
    return () => {
      live = false;
    };
  }, [repo, from]);
  return state;
}
