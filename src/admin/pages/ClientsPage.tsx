import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ClientDetails from "../components/ClientDetails";
import Money from "../components/Money";
import { formatDate } from "../data/format";
import { clientBalances } from "../data/ledgerMath";
import { useClients, useLedger, useRepository } from "../data/repository";
import type { Client, NewClient } from "../data/types";
import { emptyDraft } from "../data/entryDraft";
import "./ClientsPage.scss";

const blank: NewClient = { fullName: "", phone: "+48 ", email: "", address: "", school: "", classSemester: "", notes: "" };

const ClientForm: React.FC<{ initial: NewClient; submitLabel: string; onSubmit: (c: NewClient) => Promise<void>; onCancel: () => void }> = ({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}) => {
  const [c, setC] = useState<NewClient>(initial);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof NewClient) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setC((p) => ({ ...p, [k]: e.target.value }));
  return (
    <form
      className="entry-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await onSubmit({ ...c, fullName: c.fullName.trim() });
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        <span>Imię i nazwisko</span>
        <input value={c.fullName} onChange={set("fullName")} required minLength={2} />
      </label>
      <label>
        <span>Telefon</span>
        <input value={c.phone} onChange={set("phone")} inputMode="tel" />
      </label>
      <label>
        <span>E-mail</span>
        <input value={c.email} onChange={set("email")} type="email" />
      </label>
      <label>
        <span>Adres / forma</span>
        <input value={c.address} onChange={set("address")} placeholder="online lub adres" />
      </label>
      <label>
        <span>Szkoła</span>
        <select value={c.school} onChange={set("school")}>
          <option value="">—</option>
          {["Szkola Podstawowa", "Liceum", "Technikum", "Studia I"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label>
        <span>Klasa / semestr</span>
        <input value={c.classSemester} onChange={set("classSemester")} />
      </label>
      <label className="entry-form__wide">
        <span>Notatki</span>
        <textarea value={c.notes} onChange={set("notes")} rows={3} />
      </label>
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

const ClientsPage = () => {
  const repo = useRepository();
  const navigate = useNavigate();
  const { rows: clients, loading } = useClients();
  const { rows: ledger } = useLedger();
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  const balances = useMemo(() => clientBalances(ledger), [ledger]);
  const stats = useMemo(() => {
    const m = new Map<string, { lessons: number; last: string }>();
    for (const e of ledger) {
      const s = m.get(e.clientId) ?? { lessons: 0, last: "" };
      if (e.price > 0) s.lessons += 1;
      if (e.date > s.last) s.last = e.date;
      m.set(e.clientId, s);
    }
    return m;
  }, [ledger]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients
      .filter((c) => !q || [c.fullName, c.code, c.phone, c.email, c.school].some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, "pl"));
  }, [clients, search]);

  const owing = clients.filter((c) => (balances.get(c.id) ?? 0) < 0).length;

  return (
    <section className="clients">
      <header className="admin-page-head">
        <div>
          <h2>Klienci</h2>
          <p className="admin-muted">
            {clients.length} klientów · {owing} z saldem na minusie
          </p>
        </div>
        <div className="admin-page-head__actions">
          <button className="admin-btn admin-btn--primary" onClick={() => setAdding(true)}>
            + Dodaj klienta
          </button>
        </div>
      </header>

      {adding && (
        <div className="admin-panel-card">
          <h3>Nowy klient</h3>
          <ClientForm
            initial={blank}
            submitLabel="Zapisz klienta"
            onCancel={() => setAdding(false)}
            onSubmit={async (c) => {
              await repo.addClient(c);
              setAdding(false);
            }}
          />
        </div>
      )}

      <div className="filters">
        <input type="search" placeholder="Szukaj klienta…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {loading && <p className="admin-muted">Ładowanie…</p>}

      <ul className="client-list">
        {visible.map((c) => {
          const bal = balances.get(c.id) ?? 0;
          const st = stats.get(c.id);
          const isOpen = open === c.id;
          return (
            <li key={c.id} className={`client-card ${isOpen ? "is-open" : ""}`} data-testid="client-card">
              <button type="button" className="client-card__head" onClick={() => setOpen(isOpen ? null : c.id)} aria-expanded={isOpen}>
                <span className="client-card__code">{c.code}</span>
                <span className="client-card__name">{c.fullName}</span>
                <span className="client-card__meta">
                  {st?.lessons ?? 0} lekcji{st?.last ? ` · ost. ${formatDate(st.last)}` : ""}
                </span>
                <span className="client-card__balance">
                  <Money value={bal} signed />
                </span>
              </button>
              {isOpen && (
                <div className="client-card__body">
                  {editing === c.id ? (
                    <ClientForm
                      initial={c}
                      submitLabel="Zapisz zmiany"
                      onCancel={() => setEditing(null)}
                      onSubmit={async (patch) => {
                        await repo.updateClient(c.id, patch);
                        setEditing(null);
                      }}
                    />
                  ) : (
                    <>
                      <ClientDetails client={c} />
                      <div className="details-actions">
                        <button className="admin-btn" onClick={() => setEditing(c.id)}>
                          Edytuj
                        </button>
                        <button className="admin-btn" onClick={() => navigate("/admin/rozliczenia", { state: { draft: emptyDraft(c.id) } })}>
                          + Rozliczenie
                        </button>
                      </div>
                      <ClientHistory client={c} />
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};

const ClientHistory: React.FC<{ client: Client }> = ({ client }) => {
  const { rows } = useLedger();
  const mine = rows.filter((e) => e.clientId === client.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  if (!mine.length) return <p className="admin-muted">Brak wpisów w rozliczeniach.</p>;
  return (
    <ul className="client-history">
      {mine.map((e) => (
        <li key={e.id}>
          <span>{formatDate(e.date)}</span>
          <span>{e.price > 0 ? `${e.start}–${e.end}` : "wpłata"}</span>
          <span className="num">{e.price > 0 ? <Money value={e.price} /> : "—"}</span>
          <span className="num">{e.paid > 0 ? <Money value={e.paid} signed /> : "—"}</span>
        </li>
      ))}
    </ul>
  );
};

export default ClientsPage;
