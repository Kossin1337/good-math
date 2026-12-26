import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import ClientChip from "../components/ClientChip";
import ClientDetails from "../components/ClientDetails";
import Money from "../components/Money";
import { emptyDraft, type EntryDraft } from "../data/entryDraft";
import { formatDate, monthKey, monthLabel, todayISO, weekdayShort } from "../data/format";
import { addMinutes, minutesBetween, priceFor, summarize, toCsv, withRunningBalance, type LedgerRow } from "../data/ledgerMath";
import { useClients, useLedger, useRepository } from "../data/repository";
import { PAYMENT_LABELS, type Client, type LedgerEntry, type NewLedgerEntry, type PaymentMethod } from "../data/types";
import "./AccountingPage.scss";

/* ---------------------------------- form ---------------------------------- */

const RATES = [80, 120, 140];
const DURATIONS = [60, 90, 120];

const draftFromEntry = (e: LedgerEntry): EntryDraft => ({
  clientId: e.clientId,
  date: e.date,
  start: e.start,
  durationMinutes: Math.max(0, minutesBetween(e.start, e.end)),
  rate: 120,
  price: String(e.price),
  paid: String(e.paid),
  method: e.method,
  note: e.note,
});

const toEntry = (d: EntryDraft): NewLedgerEntry => ({
  clientId: d.clientId,
  date: d.date,
  start: d.start,
  end: addMinutes(d.start, d.durationMinutes),
  price: Number(d.price) || 0,
  paid: Number(d.paid) || 0,
  method: (Number(d.paid) || 0) > 0 ? d.method : "none",
  note: d.note.trim(),
});

interface EntryFormProps {
  clients: Client[];
  initial: EntryDraft;
  submitLabel: string;
  onSubmit: (entry: NewLedgerEntry) => Promise<void>;
  onCancel: () => void;
}

const EntryForm: React.FC<EntryFormProps> = ({ clients, initial, submitLabel, onSubmit, onCancel }) => {
  const [d, setD] = useState<EntryDraft>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof EntryDraft>(k: K, v: EntryDraft[K]) => setD((p) => ({ ...p, [k]: v }));

  const setDuration = (mins: number) => setD((p) => ({ ...p, durationMinutes: mins, price: String(priceFor(mins, p.rate)) }));
  const setRate = (rate: number) => setD((p) => ({ ...p, rate, price: String(priceFor(p.durationMinutes, rate)) }));
  const paymentOnly = d.durationMinutes === 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!d.clientId) return setErr("Wybierz klienta.");
    if (!d.date) return setErr("Podaj datę.");
    setErr(null);
    setBusy(true);
    try {
      await onSubmit(toEntry(d));
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Nie udało się zapisać.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="entry-form" onSubmit={submit}>
      <label>
        <span>Klient</span>
        <select value={d.clientId} onChange={(e) => set("clientId", e.target.value)} required>
          <option value="">— wybierz —</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} · {c.fullName}
            </option>
          ))}
        </select>
      </label>

      <label>
        <span>Data</span>
        <input type="date" value={d.date} onChange={(e) => set("date", e.target.value)} required />
      </label>

      <label>
        <span>Godzina</span>
        <input type="time" value={d.start} step={900} onChange={(e) => set("start", e.target.value)} disabled={paymentOnly} />
      </label>

      <div className="entry-form__group">
        <span>Czas lekcji</span>
        <div className="seg">
          {DURATIONS.map((m) => (
            <button type="button" key={m} className={d.durationMinutes === m ? "on" : ""} onClick={() => setDuration(m)}>
              {m / 60}h
            </button>
          ))}
          <button type="button" className={paymentOnly ? "on" : ""} onClick={() => setD((p) => ({ ...p, durationMinutes: 0, price: "0" }))}>
            tylko wpłata
          </button>
        </div>
      </div>

      <div className="entry-form__group">
        <span>Stawka / h</span>
        <div className="seg">
          {RATES.map((r) => (
            <button type="button" key={r} className={d.rate === r ? "on" : ""} onClick={() => setRate(r)} disabled={paymentOnly}>
              {r} zł
            </button>
          ))}
        </div>
      </div>

      <label>
        <span>Cena (zł)</span>
        <input type="number" min={0} step={1} inputMode="decimal" value={d.price} onChange={(e) => set("price", e.target.value)} disabled={paymentOnly} />
      </label>

      <label>
        <span>Zapłacono (zł)</span>
        <div className="with-quick">
          <input type="number" min={0} step={1} inputMode="decimal" value={d.paid} onChange={(e) => set("paid", e.target.value)} />
          <button type="button" onClick={() => set("paid", d.price)} title="Zapłacono całość" disabled={paymentOnly}>
            = cena
          </button>
        </div>
      </label>

      <div className="entry-form__group">
        <span>Płatność</span>
        <div className="seg">
          {(["cash", "blik", "transfer"] as PaymentMethod[]).map((m) => (
            <button type="button" key={m} className={d.method === m ? "on" : ""} onClick={() => set("method", m)}>
              {PAYMENT_LABELS[m]}
            </button>
          ))}
        </div>
      </div>

      <label className="entry-form__wide">
        <span>Dodatkowe info</span>
        <input type="text" value={d.note} onChange={(e) => set("note", e.target.value)} placeholder="np. zapłaci za dwie przy następnej" maxLength={300} />
      </label>

      {err && <p className="admin-error entry-form__wide">{err}</p>}

      <div className="entry-form__actions entry-form__wide">
        <button type="button" className="admin-btn" onClick={onCancel} disabled={busy}>
          Anuluj
        </button>
        <button type="submit" className="admin-btn admin-btn--primary" disabled={busy}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
};

/* ---------------------------------- page ---------------------------------- */

const AccountingPage = () => {
  const repo = useRepository();
  const { rows: ledger, loading } = useLedger();
  const { rows: clients } = useClients();
  const location = useLocation();
  const navigate = useNavigate();

  const clientsById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const allRows = useMemo(() => withRunningBalance(ledger), [ledger]);

  const months = useMemo(() => {
    const set = new Set(ledger.map((e) => monthKey(e.date)));
    set.add(monthKey(todayISO()));
    return [...set].sort().reverse();
  }, [ledger]);

  const [month, setMonth] = useState<string>("all");
  const [clientFilter, setClientFilter] = useState<string>("all");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState<EntryDraft | null>(null);

  // "Dodaj rozliczenie" from the bookings tab arrives with a prefilled draft,
  // links on the dashboard with a client to show
  useEffect(() => {
    const { draft, clientId } = (location.state ?? {}) as { draft?: EntryDraft; clientId?: string };
    if (draft || clientId) {
      if (draft) setAdding(draft);
      if (clientId) setClientFilter(clientId);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location, navigate]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows
      .filter((r) => month === "all" || monthKey(r.date) === month)
      .filter((r) => clientFilter === "all" || r.clientId === clientFilter)
      .filter((r) => methodFilter === "all" || r.method === methodFilter)
      .filter((r) => {
        if (!q) return true;
        const c = clientsById.get(r.clientId);
        return [c?.fullName, c?.code, c?.phone, r.note, r.date].some((v) => v?.toLowerCase().includes(q));
      })
      .reverse(); // newest first
  }, [allRows, month, clientFilter, methodFilter, search, clientsById]);

  const summary = useMemo(
    () => summarize(visible, clientFilter === "all" ? ledger : ledger.filter((e) => e.clientId === clientFilter)),
    [visible, ledger, clientFilter]
  );

  const exportCsv = () => {
    const blob = new Blob(["\uFEFF" + toCsv([...visible].reverse(), clientsById)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `rozliczenia-${month === "all" ? "wszystkie" : month}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const remove = async (id: string) => {
    if (!confirm("Usunąć ten wpis?")) return;
    await repo.deleteLedgerEntry(id);
    setOpen(null);
  };

  return (
    <section className="accounting">
      <header className="admin-page-head">
        <div>
          <h2>Rozliczenia</h2>
          <p className="admin-muted">Saldo = wpłaty − ceny lekcji. Na minusie = klient ma do zapłaty.</p>
        </div>
        <div className="admin-page-head__actions">
          <button className="admin-btn" onClick={exportCsv} disabled={!visible.length}>
            Eksport CSV
          </button>
          <button className="admin-btn admin-btn--primary" onClick={() => setAdding(emptyDraft(clientFilter !== "all" ? clientFilter : ""))}>
            + Dodaj wpis
          </button>
        </div>
      </header>

      {adding && (
        <div className="admin-panel-card">
          <h3>Nowy wpis</h3>
          <EntryForm
            clients={clients}
            initial={adding}
            submitLabel="Zapisz wpis"
            onCancel={() => setAdding(null)}
            onSubmit={async (e) => {
              await repo.addLedgerEntry(e);
              setAdding(null);
            }}
          />
        </div>
      )}

      <div className="summary-tiles">
        <Tile label="Lekcje" value={String(summary.lessons)} />
        <Tile label="Naliczone" value={<Money value={summary.charged} />} />
        <Tile label="Zebrane" value={<Money value={summary.collected} />} />
        <Tile label="Gotówka" value={<Money value={summary.byMethod.cash} />} />
        <Tile label="BLIK" value={<Money value={summary.byMethod.blik} />} />
        <Tile label="Przelew" value={<Money value={summary.byMethod.transfer} />} />
        <Tile label="Do zapłaty łącznie" value={<Money value={-summary.outstanding} signed />} tone="neg" />
        <Tile label="Nadpłaty łącznie" value={<Money value={summary.credit} signed />} tone="pos" />
      </div>

      <div className="filters">
        <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Miesiąc">
          <option value="all">Wszystkie miesiące</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m)}
            </option>
          ))}
        </select>
        <select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} aria-label="Klient">
          <option value="all">Wszyscy klienci</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} · {c.fullName}
            </option>
          ))}
        </select>
        <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} aria-label="Płatność">
          <option value="all">Każda płatność</option>
          {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((m) => (
            <option key={m} value={m}>
              {PAYMENT_LABELS[m]}
            </option>
          ))}
        </select>
        <input type="search" placeholder="Szukaj: klient, kod, telefon, info…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="ledger-table-wrap">
        <table className="ledger-table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Klient</th>
              <th>Godzina</th>
              <th className="num">Cena</th>
              <th>Płatność</th>
              <th className="num">Saldo</th>
              <th>Info</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={7} className="admin-muted center">
                  Ładowanie…
                </td>
              </tr>
            )}
            {!loading && !visible.length && (
              <tr>
                <td colSpan={7} className="admin-muted center">
                  Brak wpisów dla tych filtrów.
                </td>
              </tr>
            )}
            {visible.map((r) => (
              <LedgerRowView
                key={r.id}
                row={r}
                client={clientsById.get(r.clientId)}
                open={open === r.id}
                editing={editing === r.id}
                clients={clients}
                onToggle={() => {
                  setOpen(open === r.id ? null : r.id);
                  setEditing(null);
                }}
                onEdit={() => {
                  setOpen(r.id);
                  setEditing(r.id);
                }}
                onCancelEdit={() => setEditing(null)}
                onSave={async (patch) => {
                  await repo.updateLedgerEntry(r.id, patch);
                  setEditing(null);
                }}
                onDelete={() => remove(r.id)}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

const Tile: React.FC<{ label: string; value: React.ReactNode; tone?: "neg" | "pos" }> = ({ label, value, tone }) => (
  <div className={`tile ${tone ? `tile--${tone}` : ""}`}>
    <span className="tile__label">{label}</span>
    <span className="tile__value">{value}</span>
  </div>
);

interface RowProps {
  row: LedgerRow;
  client: Client | undefined;
  clients: Client[];
  open: boolean;
  editing: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSave: (patch: NewLedgerEntry) => Promise<void>;
  onDelete: () => void;
}

const LedgerRowView: React.FC<RowProps> = ({ row, client, clients, open, editing, onToggle, onEdit, onCancelEdit, onSave, onDelete }) => {
  const paymentOnly = row.price === 0 && row.paid > 0;
  return (
    <>
      <tr className={`ledger-row ${open ? "is-open" : ""}`} data-testid="ledger-row">
        <td data-label="Data">
          <span className="date">{formatDate(row.date)}</span>
          <span className="weekday">{weekdayShort(row.date)}</span>
        </td>
        <td data-label="Klient">
          <ClientChip client={client} />
        </td>
        <td data-label="Godzina">{paymentOnly ? <span className="admin-muted">wpłata</span> : `${row.start}–${row.end}`}</td>
        <td data-label="Cena" className="num">
          {paymentOnly ? <span className="admin-muted">—</span> : <Money value={row.price} />}
        </td>
        <td data-label="Płatność">
          <span className={`pay pay--${row.method}`}>
            {row.paid > 0 ? <Money value={row.paid} /> : "—"}
            <small>{PAYMENT_LABELS[row.method]}</small>
          </span>
        </td>
        <td data-label="Saldo" className="num">
          <Money value={row.balanceAfter} signed />
        </td>
        <td data-label="Info" className="info-cell">
          <button
            type="button"
            className={`info-btn ${row.note ? "has-note" : ""}`}
            onClick={onToggle}
            aria-expanded={open}
            aria-label="Szczegóły klienta i wpisu"
            title={row.note || "Pokaż dane kontaktowe"}
          >
            ⓘ
            {row.note && <span className="info-btn__preview">{row.note}</span>}
          </button>
        </td>
      </tr>
      {open && (
        <tr className="ledger-row__details">
          <td colSpan={7}>
            {editing ? (
              <EntryForm clients={clients} initial={draftFromEntry(row)} submitLabel="Zapisz zmiany" onCancel={onCancelEdit} onSubmit={onSave} />
            ) : (
              <div className="details-grid">
                <ClientDetails client={client} extraNote={row.note} />
                <div className="details-actions">
                  <button className="admin-btn" onClick={onEdit}>
                    Edytuj
                  </button>
                  <button className="admin-btn admin-btn--danger" onClick={onDelete}>
                    Usuń
                  </button>
                </div>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
};

export default AccountingPage;
