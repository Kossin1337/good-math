import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { formatDate, formatDateTime, telHref, weekdayShort } from "../data/format";
import { addMinutes } from "../data/ledgerMath";
import { useBookings, useClients, useRepository } from "../data/repository";
import { STATUS_LABELS, type Booking, type BookingSlot, type Client, type SlotStatus } from "../data/types";
import { emptyDraft } from "../data/entryDraft";
import "./BookingsPage.scss";

type Filter = "requested" | "approved" | "rejected" | "all";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "requested", label: "Nowe" },
  { key: "approved", label: "Zaakceptowane" },
  { key: "rejected", label: "Odrzucone" },
  { key: "all", label: "Wszystkie" },
];

const normalizePhone = (p: string) => p.replace(/\D/g, "").slice(-9);

const findClient = (clients: Client[], b: Booking): Client | undefined =>
  clients.find(
    (c) =>
      (b.contact.email && c.email.toLowerCase() === b.contact.email.toLowerCase()) ||
      (b.contact.phone && normalizePhone(c.phone) === normalizePhone(b.contact.phone))
  );

const smsText = (b: Booking, s: BookingSlot) => {
  const p = s.proposed!;
  return (
    `Cześć ${b.contact.fullName.split(" ")[0]}, tu Wojtek (Good Math). ` +
    `Termin ${formatDate(s.date)} o ${s.start} jest zajęty. ` +
    `Czy pasuje Ci ${formatDate(p.date)} (${weekdayShort(p.date)}) o ${p.start}? Daj znać :)`
  );
};

const BookingsPage = () => {
  const repo = useRepository();
  const navigate = useNavigate();
  const { rows: bookings, loading } = useBookings();
  const { rows: clients } = useClients();
  const [filter, setFilter] = useState<Filter>("requested");
  const [proposing, setProposing] = useState<{ slotId: string; date: string; start: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { requested: 0, approved: 0, rejected: 0, all: bookings.length };
    for (const b of bookings) for (const s of b.slots) if (s.status in c) c[s.status as Filter] += 1;
    return c;
  }, [bookings]);

  const visible = useMemo(
    () =>
      bookings
        .filter((b) => filter === "all" || b.slots.some((s) => s.status === filter || (filter === "requested" && s.status === "proposed")))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [bookings, filter]
  );

  /** Approving links (or creates) the client card so accounting can start right away. */
  const ensureClient = async (b: Booking): Promise<Client> => {
    const existing = (b.clientId && clients.find((c) => c.id === b.clientId)) || findClient(clients, b);
    if (existing) {
      if (b.clientId !== existing.id) await repo.linkBookingClient(b.id, existing.id);
      return existing;
    }
    const created = await repo.addClient({
      fullName: b.contact.fullName,
      phone: b.contact.phone,
      email: b.contact.email,
      address: b.where === "onsite" ? "ul. Chodecka 1 (na miejscu)" : "online",
      school: b.school,
      classSemester: b.classSemester,
      notes: b.additionalInfo ?? "",
    });
    await repo.linkBookingClient(b.id, created.id);
    return created;
  };

  const setStatus = async (b: Booking, s: BookingSlot, status: SlotStatus) => {
    if (status === "approved") await ensureClient(b);
    await repo.reviewSlot(b.id, s.id, { status, proposed: null });
  };

  const saveProposal = async (b: Booking, s: BookingSlot) => {
    if (!proposing || !proposing.date || !proposing.start) return;
    await repo.reviewSlot(b.id, s.id, { status: "proposed", proposed: { date: proposing.date, start: proposing.start } });
    setProposing(null);
  };

  const copySms = async (b: Booking, s: BookingSlot) => {
    try {
      await navigator.clipboard.writeText(smsText(b, s));
      setCopied(s.id);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      alert(smsText(b, s));
    }
  };

  const toAccounting = async (b: Booking, s: BookingSlot) => {
    const c = await ensureClient(b);
    const draft = emptyDraft(c.id);
    const eff = s.status === "proposed" && s.proposed ? s.proposed : { date: s.date, start: s.start };
    navigate("/admin/rozliczenia", {
      state: { draft: { ...draft, date: eff.date, start: eff.start, durationMinutes: s.durationMinutes, price: String((s.durationMinutes / 60) * 120) } },
    });
  };

  return (
    <section className="bookings">
      <header className="admin-page-head">
        <div>
          <h2>Zgłoszenia</h2>
          <p className="admin-muted">Każdy termin akceptujesz osobno. Akceptacja tworzy kartę klienta.</p>
        </div>
      </header>

      <div className="chip-filters" role="tablist">
        {FILTERS.map((f) => (
          <button key={f.key} role="tab" aria-selected={filter === f.key} className={`chip ${filter === f.key ? "on" : ""}`} onClick={() => setFilter(f.key)}>
            {f.label}
            <span className="chip__count">{counts[f.key]}</span>
          </button>
        ))}
      </div>

      {loading && <p className="admin-muted">Ładowanie…</p>}
      {!loading && !visible.length && <p className="admin-muted empty">Nic tu nie ma. 🎉</p>}

      <ul className="booking-list">
        {visible.map((b) => {
          const client = b.clientId ? clients.find((c) => c.id === b.clientId) : findClient(clients, b);
          return (
            <li key={b.id} className="booking-card" data-testid="booking-card">
              <header className="booking-card__head">
                <div>
                  <h3>{b.contact.fullName}</h3>
                  <p className="admin-muted">
                    {formatDateTime(b.createdAt)} · {b.where === "online" ? "Online" : "Na miejscu"} · {b.school}
                    {b.classSemester ? `, ${b.classSemester}` : ""}
                    {client && <span className="linked"> · {client.code}</span>}
                  </p>
                </div>
                <div className="booking-card__contact">
                  {b.contact.phone && (
                    <a href={telHref(b.contact.phone)} className="admin-btn admin-btn--small">
                      📞 {b.contact.phone}
                    </a>
                  )}
                  {b.contact.email && (
                    <a href={`mailto:${b.contact.email}`} className="admin-btn admin-btn--small">
                      ✉ {b.contact.email}
                    </a>
                  )}
                </div>
              </header>

              {b.additionalInfo && <p className="booking-card__note">„{b.additionalInfo}”</p>}

              <ul className="slot-list">
                {b.slots.map((s) => (
                  <li key={s.id} className={`slot slot--${s.status}`} data-testid="slot">
                    <div className="slot__when">
                      <span className="slot__date">
                        {weekdayShort(s.date)} {formatDate(s.date)}
                      </span>
                      <span className="slot__time">
                        {s.start}–{addMinutes(s.start, s.durationMinutes)} <small>({s.durationMinutes} min)</small>
                      </span>
                      {s.status === "proposed" && s.proposed && (
                        <span className="slot__proposed">
                          → propozycja: {weekdayShort(s.proposed.date)} {formatDate(s.proposed.date)} o {s.proposed.start}
                        </span>
                      )}
                    </div>
                    <span className={`status status--${s.status}`}>{STATUS_LABELS[s.status]}</span>

                    <div className="slot__actions">
                      {s.status !== "approved" && (
                        <button className="admin-btn admin-btn--small admin-btn--ok" onClick={() => setStatus(b, s, "approved")}>
                          Akceptuj
                        </button>
                      )}
                      {s.status !== "rejected" && (
                        <button className="admin-btn admin-btn--small admin-btn--danger" onClick={() => setStatus(b, s, "rejected")}>
                          Odrzuć
                        </button>
                      )}
                      {s.status !== "approved" && (
                        <button
                          className="admin-btn admin-btn--small"
                          onClick={() => setProposing(proposing?.slotId === s.id ? null : { slotId: s.id, date: s.proposed?.date ?? s.date, start: s.proposed?.start ?? s.start })}
                        >
                          Inna godzina
                        </button>
                      )}
                      {s.status === "proposed" && (
                        <button className="admin-btn admin-btn--small" onClick={() => copySms(b, s)}>
                          {copied === s.id ? "Skopiowano ✓" : "Kopiuj SMS"}
                        </button>
                      )}
                      {s.status === "approved" && (
                        <button className="admin-btn admin-btn--small" onClick={() => toAccounting(b, s)}>
                          + Rozliczenie
                        </button>
                      )}
                    </div>

                    {proposing?.slotId === s.id && (
                      <form
                        className="propose-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          saveProposal(b, s);
                        }}
                      >
                        <input type="date" value={proposing.date} onChange={(e) => setProposing({ ...proposing, date: e.target.value })} required />
                        <input type="time" step={900} value={proposing.start} onChange={(e) => setProposing({ ...proposing, start: e.target.value })} required />
                        <button type="submit" className="admin-btn admin-btn--small admin-btn--primary">
                          Zapisz propozycję
                        </button>
                        <button type="button" className="admin-btn admin-btn--small" onClick={() => setProposing(null)}>
                          Anuluj
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default BookingsPage;
