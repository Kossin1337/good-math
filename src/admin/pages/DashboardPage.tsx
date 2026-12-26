import { useMemo } from "react";
import { Link } from "react-router-dom";
import ChartCard from "../charts/ChartCard";
import KpiTile from "../charts/KpiTile";
import SeriesChart from "../charts/SeriesChart";
import { toWarsaw } from "../data/dates";
import { formatDate, formatMoney, formatNumber, formatZl, plural, telHref, weekdayShort } from "../data/format";
import { addMinutes } from "../data/ledgerMath";
import { useBookings, useClients, useLedger, useVisits } from "../data/repository";
import { attentionItems, businessStats, inRange, isComparable, makeBuckets, makePeriod, sumByBucket, upcomingLessons, webStats, type AttentionItem } from "../data/stats";
import type { Client } from "../data/types";
import { bucketLabels } from "./buckets";
import "./DashboardPage.scss";

const MAX_ITEMS = 7;

const Attention: React.FC<{ item: AttentionItem; client?: Client }> = ({ item, client }) => {
  const name = client?.fullName ?? "";
  const days = plural(item.days ?? 0, "dzień", "dni", "dni");
  switch (item.kind) {
    case "pending":
      return (
        <Link to="/admin/zgloszenia" className="todo todo--now">
          <b>{plural(item.count!, "termin czeka", "terminy czekają", "terminów czeka")} na Twoją decyzję</b>
          <span>{item.days ? `Najstarsze zgłoszenie sprzed: ${days}` : "Wszystkie z ostatniej doby"}</span>
        </Link>
      );
    case "debt":
      return (
        <Link to="/admin/rozliczenia" state={{ clientId: item.clientId }} className="todo todo--debt">
          <b>
            {name}: {formatMoney(item.amount!)} do zapłaty
          </b>
          <span>Ostatnia lekcja: {item.days ? `${days} temu` : "dzisiaj"}</span>
        </Link>
      );
    case "prepaid":
      return (
        <Link to="/admin/rozliczenia" state={{ clientId: item.clientId }} className="todo">
          <b>{name}: kończy się przedpłata</b>
          <span>Zostało {formatMoney(item.amount!)}, mniej niż cena ostatniej lekcji</span>
        </Link>
      );
    case "inactive":
      return (
        <Link to="/admin/klienci" className="todo">
          <b>{name}: brak lekcji od {days}</b>
          <span>I żadnej zaplanowanej. Może warto się odezwać?</span>
        </Link>
      );
  }
};

const DashboardPage = () => {
  const { rows: bookings, loading: l1 } = useBookings();
  const { rows: clients, loading: l2 } = useClients();
  const { rows: ledger, loading: l3 } = useLedger();
  const today = toWarsaw(new Date()).date;
  const period = useMemo(() => makePeriod("28d", today), [today]);
  const visits = useVisits(period.previous.from);

  const web = useMemo(() => webStats(visits.rows, period.current), [visits.rows, period]);
  const webBefore = useMemo(() => webStats(visits.rows, period.previous), [visits.rows, period]);
  const biz = useMemo(() => businessStats(ledger, bookings, period), [ledger, bookings, period]);

  const days = useMemo(() => makeBuckets(period.current, "day"), [period]);
  const daysBefore = useMemo(() => makeBuckets(period.previous, "day"), [period]);
  const visitsByDay = sumByBucket(web.rows, days, (v) => v.date, () => 1);
  const visitsBefore = sumByBucket(webBefore.rows, daysBefore, (v) => v.date, () => 1);
  const requestsByDay = sumByBucket(biz.cur.requests, days, (b) => toWarsaw(b.createdAt).date, () => 1);

  const half = useMemo(() => {
    const months = makeBuckets(makePeriod("12m", today).current, "month").slice(-6);
    const rows = ledger.filter((e) => inRange(e.date, { from: months[0].from, to: today }));
    return {
      months,
      charged: sumByBucket(rows, months, (e) => e.date, (e) => e.price),
      collected: sumByBucket(rows, months, (e) => e.date, (e) => e.paid),
    };
  }, [ledger, today]);

  const todo = useMemo(() => attentionItems(bookings, clients, ledger, today, new Date()), [bookings, clients, ledger, today]);
  const upcoming = useMemo(() => upcomingLessons(bookings, today), [bookings, today]);
  const byId = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const loading = l1 || l2 || l3;

  const dayText = bucketLabels(days, "day");
  const monthText = bucketLabels(half.months, "month");
  const compareVisits = !visits.error && !visits.truncated && isComparable(visits.rows.map((v) => toWarsaw(v.startedAt).date), period);
  const compareLedger = isComparable(ledger.map((e) => e.date), period);
  const compareRequests = isComparable(bookings.map((b) => toWarsaw(b.createdAt).date), period);

  return (
    <section className="dashboard" aria-busy={loading || visits.loading}>
      <header className="admin-page-head">
        <div>
          <h2>Pulpit</h2>
          <p className="admin-muted">Ostatnie 28 dni w porównaniu z poprzednimi 28 dniami.</p>
        </div>
      </header>

      <div className="kpi-row">
        <KpiTile
          label="Wizyty na stronie"
          value={visits.error ? "—" : formatNumber(web.visits)}
          now={web.visits}
          before={compareVisits ? webBefore.visits : undefined}
          format={formatNumber}
          spark={visitsByDay}
        />
        <KpiTile label="Nowe zgłoszenia" value={formatNumber(biz.cur.requests.length)} now={biz.cur.requests.length} before={compareRequests ? biz.prev.requests.length : undefined} spark={requestsByDay} />
        <KpiTile
          label="Lekcje"
          value={formatNumber(biz.cur.lessons)}
          now={biz.cur.lessons}
          before={compareLedger ? biz.prev.lessons : undefined}
          spark={sumByBucket(biz.cur.lessonRows, days, (e) => e.date, () => 1)}
        />
        <KpiTile
          label="Wpłaty"
          value={formatZl(biz.cur.collected)}
          now={biz.cur.collected}
          before={compareLedger ? biz.prev.collected : undefined}
          format={formatZl}
          spark={sumByBucket(biz.cur.rows, days, (e) => e.date, (e) => e.paid)}
        />
      </div>

      <div className="stats-grid">
        <ChartCard title="Wymaga uwagi" empty={!loading && !todo.length && "Wszystko załatwione."}>
          <div className="todo-list" data-testid="todo">
            {todo.slice(0, MAX_ITEMS).map((t) => (
              <Attention key={`${t.kind}-${t.clientId ?? ""}`} item={t} client={byId.get(t.clientId ?? "")} />
            ))}
            {todo.length > MAX_ITEMS && <p className="admin-muted">i jeszcze {todo.length - MAX_ITEMS}</p>}
          </div>
        </ChartCard>

        <ChartCard
          title="Najbliższe 7 dni"
          hint={upcoming.length ? `${plural(upcoming.length, "lekcja", "lekcje", "lekcji")} z zaakceptowanych zgłoszeń` : undefined}
          empty={!loading && !upcoming.length && "Brak zaakceptowanych terminów."}
        >
          <ul className="agenda" data-testid="agenda">
            {upcoming.map(({ booking, slot }) => (
              <li key={booking.id + slot.id}>
                <span className="agenda__when">
                  {weekdayShort(slot.date)} {formatDate(slot.date).slice(0, 5)}
                  <b>
                    {slot.start}–{addMinutes(slot.start, slot.durationMinutes)}
                  </b>
                </span>
                <span className="agenda__who">
                  {booking.contact.fullName}
                  <small>{booking.where === "online" ? "Online" : "Na miejscu"}</small>
                </span>
                {booking.contact.phone && (
                  <a href={telHref(booking.contact.phone)} className="admin-btn admin-btn--small" aria-label={`Zadzwoń: ${booking.contact.fullName}`}>
                    Zadzwoń
                  </a>
                )}
              </li>
            ))}
          </ul>
        </ChartCard>

        <ChartCard
          title="Wizyty dziennie"
          hint="Dzisiejszy dzień jeszcze trwa."
          empty={visits.error ? "Nie udało się pobrać wizyt. Sprawdź, czy reguły Firestore są wdrożone." : !visits.loading && !web.visits && "Brak wizyt w tym okresie."}
          table={{ head: ["Dzień", "Wizyty", "28 dni wcześniej"], rows: days.map((_, i) => [dayText.tips[i], visitsByDay[i], visitsBefore[i]]).reverse() }}
        >
          <SeriesChart
            kind="line"
            label="Wizyty dziennie"
            {...dayText}
            integer
            partialLast
            format={formatNumber}
            series={[
              { name: "ten okres", color: "var(--viz-1)", values: visitsByDay },
              ...(!compareVisits ? [] : [{ name: "28 dni wcześniej", color: "var(--viz-context)", values: visitsBefore, context: true }]),
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Finanse miesięcznie"
          hint="Bieżący miesiąc jeszcze trwa."
          empty={!loading && !half.charged.some(Boolean) && !half.collected.some(Boolean) && "Brak wpisów w rozliczeniach."}
          table={{ head: ["Miesiąc", "Naliczone", "Wpłaty"], rows: half.months.map((_, i) => [monthText.tips[i], formatMoney(half.charged[i]), formatMoney(half.collected[i])]).reverse() }}
        >
          <SeriesChart
            kind="columns"
            label="Naliczone i wpłacone kwoty miesięcznie"
            {...monthText}
            partialLast
            format={formatMoney}
            formatAxis={formatNumber}
            series={[
              { name: "Naliczone", color: "var(--viz-2)", values: half.charged },
              { name: "Wpłaty", color: "var(--viz-1)", values: half.collected },
            ]}
          />
        </ChartCard>
      </div>
    </section>
  );
};

export default DashboardPage;
