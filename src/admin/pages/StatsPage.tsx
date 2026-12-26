import { useMemo, useState } from "react";
import { NavLink, Navigate, useParams, useSearchParams } from "react-router-dom";
import { slug } from "../../analytics/classify";
import BarList from "../charts/BarList";
import ChartCard from "../charts/ChartCard";
import Heatmap from "../charts/Heatmap";
import KpiTile from "../charts/KpiTile";
import SegmentedBar from "../charts/SegmentedBar";
import SeriesChart from "../charts/SeriesChart";
import { WEEKDAYS, toWarsaw } from "../data/dates";
import { formatHours, formatMoney, formatNumber, formatPercent, formatSeconds, formatZl, plural } from "../data/format";
import { useBookings, useClients, useLedger, useVisits } from "../data/repository";
import { LESSON_HOURS, PERIODS, businessStats, isComparable, makeBuckets, makePeriod, ratio, sumByBucket, webStats, type Period, type PeriodKey } from "../data/stats";
import { PAYMENT_LABELS } from "../data/types";
import { bucketLabels } from "./buckets";
import "./StatsPage.scss";

const SOURCE_LABELS: Record<string, string> = {
  direct: "Bezpośrednio", google: "Google", "google-ads": "Google Ads", bing: "Bing", duckduckgo: "DuckDuckGo", facebook: "Facebook",
  messenger: "Messenger", instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn", olx: "OLX",
};
const sourceName = (s: string) => SOURCE_LABELS[s] ?? s[0].toUpperCase() + s.slice(1);
const DEVICE = {
  mobile: { name: "Telefon", color: "var(--viz-1)" },
  desktop: { name: "Komputer", color: "var(--viz-2)" },
  tablet: { name: "Tablet", color: "var(--viz-3)" },
} as const;
const SECTION_LABELS: Record<string, string> = { about: "O mnie", reviews: "Opinie", prices: "Cennik", contact: "Kontakt" };
const WHERE_LABELS: Record<string, string> = { online: "Online", onsite: "Na miejscu" };
const SCHOOL_LABELS: Record<string, string> = { "Szkola Podstawowa": "Szkoła podstawowa", "Studia I": "Studia" };

const share = (n: number, of: number) => formatPercent(ratio(n, of));
const TOP = 7;

/* --------------------------------- website --------------------------------- */

const WebsiteStats: React.FC<{ period: Period }> = ({ period }) => {
  const { rows, truncated, loading, error } = useVisits(period.previous.from);
  const cur = useMemo(() => webStats(rows, period.current), [rows, period]);
  const prev = useMemo(() => webStats(rows, period.previous), [rows, period]);
  // no comparison when tracking started too recently or older visits were cut off
  const compare = !truncated && isComparable([...prev.rows, ...cur.rows].map((v) => v.date), period);

  const buckets = makeBuckets(period.current, period.unit);
  const bucketsBefore = makeBuckets(period.previous, period.unit);
  const text = bucketLabels(buckets, period.unit);
  const visits = sumByBucket(cur.rows, buckets, (v) => v.date, () => 1);
  const before = sumByBucket(prev.rows, bucketsBefore, (v) => v.date, () => 1);

  if (error) return <p className="admin-error">Nie udało się pobrać wizyt. Sprawdź, czy reguły Firestore są wdrożone.</p>;
  if (!loading && !cur.visits) {
    return (
      <p className="chart-empty">
        Brak wizyt w tym okresie. Licznik działa od chwili wdrożenia tej wersji strony i nie widzi wcześniejszego ruchu.
      </p>
    );
  }

  const sources = cur.sources.slice(0, TOP);
  const other = cur.sources.slice(TOP);
  if (other.length) {
    sources.push(other.reduce((a, s) => ({ source: "inne", visits: a.visits + s.visits, engaged: a.engaged + s.engaged, leads: a.leads + s.leads }), { source: "inne", visits: 0, engaged: 0, leads: 0 }));
  }
  const biggestDrop = cur.funnel.slice(1).reduce(
    (worst, step, i) => {
      const from = cur.funnel[i].count;
      const lost = from - step.count;
      // the first step is always the largest loss, so look for the weak spot inside the booking flow
      return i > 0 && from > 0 && lost / from > worst.rate ? { rate: lost / from, label: step.label, lost } : worst;
    },
    { rate: 0, label: "", lost: 0 }
  );

  return (
    <div className={loading ? "is-loading" : ""}>
      {truncated && <p className="admin-muted stats-note">Pokazuję ostatnie 10 000 wizyt, starsze są pominięte. Wybierz krótszy okres, aby zobaczyć porównanie.</p>}
      <div className="kpi-row">
        <KpiTile label="Wizyty" value={formatNumber(cur.visits)} now={cur.visits} before={compare ? prev.visits : undefined} format={formatNumber} />
        <KpiTile
          label="Wysłane formularze"
          value={formatNumber(cur.leads)}
          now={cur.leads}
          before={compare ? prev.leads : undefined}
          note={compare ? undefined : `rezerwacje ${cur.actions.booking}, kontakt ${cur.actions.contact}`}
        />
        <KpiTile
          label="Konwersja (wizyta → formularz)"
          value={formatPercent(cur.leadRate)}
          now={cur.leadRate}
          before={compare ? prev.leadRate : undefined}
          mode="points"
          format={formatPercent}
        />
        <KpiTile
          label="Zaangażowane wizyty"
          value={formatPercent(cur.engagedRate)}
          now={cur.engagedRate}
          before={compare ? prev.engagedRate : undefined}
          mode="points"
          format={formatPercent}
          note={`typowo ${formatSeconds(cur.medianSeconds)} na stronie`}
        />
      </div>

      {!loading && !compare && !truncated && <p className="admin-muted stats-note">Historia jest za krótka, aby porównać z poprzednim okresem.</p>}
      <div className="stats-grid">
        <ChartCard
          wide
          title="Wizyty"
          hint={period.unit === "day" ? "Dziennie, dzisiejszy dzień jeszcze trwa" : period.unit === "week" ? "Tygodniowo" : "Miesięcznie, bieżący miesiąc jeszcze trwa"}
          table={{
            head: ["Okres", "Wizyty", ...(compare ? ["Poprzedni okres"] : [])],
            rows: buckets.map((_, i) => [text.tips[i], visits[i], ...(compare ? [before[i] ?? "—"] : [])]).reverse(),
          }}
        >
          <SeriesChart
            kind="line"
            label="Wizyty w czasie"
            partialLast={period.unit !== "week"}
            {...text}
            integer
            format={formatNumber}
            series={[
              { name: "ten okres", color: "var(--viz-1)", values: visits },
              ...(compare
                ? [{ name: period.unit === "month" ? "rok wcześniej" : "poprzedni okres", color: "var(--viz-context)", values: buckets.map((_, i) => before[i] ?? null), context: true }]
                : []),
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Droga do rezerwacji"
          hint={biggestDrop.rate > 0 ? `Najwięcej osób odpada przed krokiem „${biggestDrop.label}”: ${formatPercent(biggestDrop.rate)} (${biggestDrop.lost}).` : undefined}
          table={{
            head: ["Krok", "Wizyty", "Z poprzedniego kroku", "Ze wszystkich"],
            rows: cur.funnel.map((f, i) => [f.label, f.count, i ? share(f.count, cur.funnel[i - 1].count) : "—", share(f.count, cur.visits)]),
          }}
        >
          <BarList
            max={cur.visits}
            rows={cur.funnel.map((f, i) => ({
              key: f.label,
              label: f.label,
              value: f.count,
              text: formatNumber(f.count),
              note: i ? `${share(f.count, cur.funnel[i - 1].count)} z poprzedniego kroku` : undefined,
            }))}
          />
        </ChartCard>

        <ChartCard
          title="Skąd przychodzą"
          hint="Liczba wizyt i ile z nich skończyło się wysłanym formularzem."
          table={{
            head: ["Źródło", "Wizyty", "Zaangażowane", "Formularze", "Konwersja"],
            rows: cur.sources.map((s) => [sourceName(s.source), s.visits, share(s.engaged, s.visits), s.leads, share(s.leads, s.visits)]),
          }}
        >
          <BarList
            rows={sources.map((s) => ({
              key: s.source,
              label: sourceName(s.source),
              value: s.visits,
              text: formatNumber(s.visits),
              note: `${plural(s.leads, "formularz", "formularze", "formularzy")} (${share(s.leads, s.visits)})`,
            }))}
          />
        </ChartCard>

        <ChartCard
          title="Kiedy odwiedzają stronę"
          hint="Czas polski."
          table={{
            head: ["Dzień", ...cur.heat[0].map((_, i) => `${i * 2}–${i * 2 + 2}`)],
            rows: cur.heat.map((r, d) => [WEEKDAYS[d], ...r]),
          }}
        >
          <Heatmap
            label="Wizyty według dnia tygodnia i godziny"
            data={cur.heat}
            columns={cur.heat[0].map((_, i) => (i % 2 ? "" : `${i * 2}`))}
            describe={(day, c, v) => `${day} ${c * 2}:00–${c * 2 + 2}:00, ${plural(v, "wizyta", "wizyty", "wizyt")}`}
          />
        </ChartCard>

        <ChartCard
          title="Co oglądają"
          hint="Odsetek wizyt, które dotarły do sekcji."
          table={{ head: ["Sekcja", "Wizyty", "Odsetek"], rows: cur.sections.map((s) => [SECTION_LABELS[s.section], s.count, share(s.count, cur.visits)]) }}
        >
          <BarList max={cur.visits} rows={cur.sections.map((s) => ({ key: s.section, label: SECTION_LABELS[s.section], value: s.count, text: share(s.count, cur.visits) }))} />
        </ChartCard>

        <ChartCard
          title="Urządzenia"
          hint={cur.devices.filter((d) => d.visits).map((d) => `${DEVICE[d.device].name}: konwersja ${share(d.leads, d.visits)}`).join(" · ")}
          table={{ head: ["Urządzenie", "Wizyty", "Formularze", "Konwersja"], rows: cur.devices.map((d) => [DEVICE[d.device].name, d.visits, d.leads, share(d.leads, d.visits)]) }}
        >
          <SegmentedBar
            format={formatNumber}
            segments={(["mobile", "desktop", "tablet"] as const).map((k) => ({ key: k, ...DEVICE[k], value: cur.devices.find((d) => d.device === k)!.visits }))}
          />
        </ChartCard>

        <ChartCard title="Co robią" hint="Liczba wizyt z daną akcją.">
          <BarList
            rows={[
              { key: "b", label: "Wysłana rezerwacja", value: cur.actions.booking, text: formatNumber(cur.actions.booking) },
              { key: "c", label: "Formularz kontaktowy", value: cur.actions.contact, text: formatNumber(cur.actions.contact) },
              { key: "p", label: "Kliknięty telefon", value: cur.actions.phone, text: formatNumber(cur.actions.phone) },
              { key: "m", label: "Otwarta mapa", value: cur.actions.map, text: formatNumber(cur.actions.map) },
            ]}
          />
          {cur.actions.errors > 0 && (
            <p className="admin-error stats-note">⚠ W {plural(cur.actions.errors, "wizycie", "wizytach", "wizytach")} wysyłka rezerwacji się nie powiodła.</p>
          )}
        </ChartCard>

        <LinkBuilder />
      </div>
      <p className="admin-muted stats-foot">
        Licznik nie używa plików cookie i nie zapisuje danych osobowych, dlatego liczy wizyty, a nie unikalne osoby. Odświeżenie strony to nowa wizyta.
        Pomija boty, przeglądarki z włączonym „nie śledź” i urządzenia, na których logujesz się do panelu.
      </p>
    </div>
  );
};

/** Builds a link whose visits show up under their own name in "Skąd przychodzą". */
const LinkBuilder = () => {
  const [name, setName] = useState("");
  const [copied, setCopied] = useState(false);
  const source = slug(name);
  const url = `${window.location.origin}/?utm_source=${source || "ulotka"}`;
  return (
    <ChartCard wide title="Link do reklamy" hint="Nazwij miejsce, w którym wstawisz link. Wizyty z niego pojawią się osobno w źródłach.">
      <form
        className="link-builder"
        onSubmit={async (e) => {
          e.preventDefault();
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="np. ulotka, grupa facebook" aria-label="Nazwa miejsca" maxLength={60} />
        <button className="admin-btn" disabled={!source}>
          {copied ? "Skopiowano" : "Kopiuj link"}
        </button>
        <code>{url}</code>
      </form>
    </ChartCard>
  );
};

/* --------------------------------- lessons --------------------------------- */

const LessonStats: React.FC<{ period: Period }> = ({ period }) => {
  const { rows: ledger, loading: l1 } = useLedger();
  const { rows: bookings, loading: l2 } = useBookings();
  const { rows: clients } = useClients();
  const s = useMemo(() => businessStats(ledger, bookings, period), [ledger, bookings, period]);
  const byId = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const buckets = makeBuckets(period.current, period.unit === "day" && period.key === "28d" ? "week" : period.unit);
  const unit = period.key === "28d" ? "week" : period.unit;
  const text = bucketLabels(buckets, unit);
  const charged = sumByBucket(s.cur.rows, buckets, (e) => e.date, (e) => e.price);
  const collected = sumByBucket(s.cur.rows, buckets, (e) => e.date, (e) => e.paid);
  const compare = isComparable(ledger.map((e) => e.date), period);
  const has = (n: number) => (n > 0 ? n : undefined);
  const totalHeat = s.heat.flat().some(Boolean);
  const noRequests = !s.cur.requests.length && "Brak zgłoszeń w tym okresie.";

  return (
    <div className={l1 || l2 ? "is-loading" : ""}>
      <div className="kpi-row">
        <KpiTile label="Wpłaty" value={formatZl(s.cur.collected)} now={s.cur.collected} before={compare ? s.prev.collected : undefined} format={formatZl} />
        <KpiTile label="Lekcje" value={formatNumber(s.cur.lessons)} now={s.cur.lessons} before={compare ? s.prev.lessons : undefined} note={`${formatNumber(s.cur.hours)} h nauczania`} />
        <KpiTile
          label="Średnio za godzinę"
          value={s.cur.hourly === null ? "—" : formatZl(s.cur.hourly)}
          now={s.cur.hourly}
          before={compare ? s.prev.hourly : undefined}
          format={formatZl}
        />
        <KpiTile label="Aktywni klienci" value={formatNumber(s.cur.clients.size)} now={s.cur.clients.size} before={compare ? s.prev.clients.size : undefined} note={`nowi: ${s.newClients}`} />
        <KpiTile
          label="Powracający klienci"
          value={formatPercent(s.retention.rate)}
          note={s.retention.of ? `${s.retention.returned} z ${s.retention.of} z poprzedniego okresu` : "brak klientów w poprzednim okresie"}
        />
        <KpiTile
          label="Przychód na klienta"
          value={s.cur.clients.size ? formatZl(s.cur.charged / s.cur.clients.size) : "—"}
          now={ratio(s.cur.charged, s.cur.clients.size)}
          before={compare ? ratio(s.prev.charged, s.prev.clients.size) : undefined}
          format={formatZl}
        />
        <KpiTile
          label="Zaakceptowane terminy"
          value={formatPercent(ratio(s.acceptance.approved, s.acceptance.decided))}
          note={`${s.acceptance.approved} z ${s.acceptance.decided} rozpatrzonych`}
        />
        <KpiTile label="Czas odpowiedzi" value={formatHours(s.responseHours)} note="typowo, od zgłoszenia do decyzji" />
      </div>

      {!l1 && !compare && <p className="admin-muted stats-note">Historia jest za krótka, aby porównać z poprzednim okresem.</p>}
      <div className="stats-grid">
        <ChartCard
          wide
          title="Naliczone i wpłacone"
          hint={unit === "month" ? "Miesięcznie, bieżący miesiąc jeszcze trwa" : unit === "week" ? "Tygodniowo" : "Dziennie"}
          empty={!has(s.cur.charged) && !has(s.cur.collected) && "Brak wpisów w rozliczeniach w tym okresie."}
          table={{ head: ["Okres", "Naliczone", "Wpłaty"], rows: buckets.map((_, i) => [text.tips[i], formatMoney(charged[i]), formatMoney(collected[i])]).reverse() }}
        >
          <SeriesChart
            kind="columns"
            label="Naliczone i wpłacone kwoty"
            partialLast={unit !== "week"}
            {...text}
            format={formatMoney}
            formatAxis={formatNumber}
            series={[
              { name: "Naliczone", color: "var(--viz-2)", values: charged },
              { name: "Wpłaty", color: "var(--viz-1)", values: collected },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Najwięksi klienci"
          hint="Według wartości lekcji."
          empty={!s.topClients.length && "Brak lekcji w tym okresie."}
          table={{
            head: ["Klient", "Lekcje", "Wartość", "Udział"],
            rows: s.topClients.map((c) => [byId.get(c.clientId)?.fullName ?? "Usunięty klient", c.lessons, formatMoney(c.charged), share(c.charged, s.cur.charged)]),
          }}
        >
          <BarList
            rows={s.topClients.slice(0, TOP).map((c) => ({
              key: c.clientId,
              label: byId.get(c.clientId)?.fullName ?? "Usunięty klient",
              value: c.charged,
              text: formatZl(c.charged),
              note: `${plural(c.lessons, "lekcja", "lekcje", "lekcji")}, ${share(c.charged, s.cur.charged)} całości`,
            }))}
          />
        </ChartCard>

        <ChartCard
          title="Kiedy uczysz"
          hint="Suma godzin lekcji."
          empty={!totalHeat && "Brak lekcji w tym okresie."}
          table={{ head: ["Dzień", ...LESSON_HOURS.map((h) => `${h}:00`)], rows: s.heat.map((r, d) => [WEEKDAYS[d], ...r.map(formatNumber)]) }}
        >
          <Heatmap
            label="Godziny lekcji według dnia tygodnia"
            data={s.heat}
            columns={LESSON_HOURS.map((h, i) => (i % 2 ? "" : `${h}`))}
            describe={(day, c, v) => `${day} ${LESSON_HOURS[c]}:00–${LESSON_HOURS[c] + 1}:00, ${formatNumber(v)} h`}
          />
        </ChartCard>

        <ChartCard
          title="Metody płatności"
          empty={!has(s.cur.collected) && "Brak wpłat w tym okresie."}
          table={{ head: ["Metoda", "Kwota", "Udział"], rows: (["blik", "cash", "transfer"] as const).map((m) => [PAYMENT_LABELS[m], formatMoney(s.byMethod[m]), share(s.byMethod[m], s.cur.collected)]) }}
        >
          <SegmentedBar
            format={formatZl}
            segments={[
              { key: "blik", name: PAYMENT_LABELS.blik, value: s.byMethod.blik, color: "var(--viz-1)" },
              { key: "cash", name: PAYMENT_LABELS.cash, value: s.byMethod.cash, color: "var(--viz-2)" },
              { key: "transfer", name: PAYMENT_LABELS.transfer, value: s.byMethod.transfer, color: "var(--viz-3)" },
            ]}
          />
        </ChartCard>

        <ChartCard
          title="Kto się zgłasza"
          hint={s.leadDays !== null ? `Typowo prosi o termin za ${plural(s.leadDays, "dzień", "dni", "dni")}. ${s.where.map((w) => `${WHERE_LABELS[w.key] ?? w.key}: ${w.count}`).join(", ")}.` : undefined}
          empty={noRequests}
          table={{ head: ["Szkoła", "Zgłoszenia", "Udział"], rows: s.schools.map((x) => [SCHOOL_LABELS[x.key] ?? x.key, x.count, share(x.count, s.cur.requests.length)]) }}
        >
          <BarList rows={s.schools.map((x) => ({ key: x.key, label: SCHOOL_LABELS[x.key] ?? x.key, value: x.count, text: formatNumber(x.count) }))} />
        </ChartCard>
      </div>
    </div>
  );
};

/* ---------------------------------- page ----------------------------------- */

const VIEWS = { strona: WebsiteStats, lekcje: LessonStats };

const StatsPage = () => {
  const { view = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const raw = params.get("okres") ?? "";
  const key: PeriodKey = raw in PERIODS ? (raw as PeriodKey) : "28d";
  const today = toWarsaw(new Date()).date;
  const period = useMemo(() => makePeriod(key, today), [key, today]);

  if (!(view in VIEWS)) return <Navigate to="/admin/statystyki/strona" replace />;
  const View = VIEWS[view as keyof typeof VIEWS];
  const search = `?${params}`;

  return (
    <section className="stats">
      <header className="admin-page-head">
        <div>
          <h2>Statystyki</h2>
          <p className="admin-muted">{key === "12m" ? "Porównanie z tym samym okresem rok wcześniej." : "Porównanie z poprzednim okresem tej samej długości."}</p>
        </div>
      </header>
      <div className="stats-bar">
        <nav className="stats-switch" aria-label="Rodzaj statystyk">
          <NavLink to={{ pathname: "/admin/statystyki/strona", search }}>Strona WWW</NavLink>
          <NavLink to={{ pathname: "/admin/statystyki/lekcje", search }}>Lekcje i finanse</NavLink>
        </nav>
        <div className="stats-switch" role="group" aria-label="Okres">
          {(Object.keys(PERIODS) as PeriodKey[]).map((k) => (
            <button key={k} type="button" aria-pressed={k === key} onClick={() => setParams({ okres: k }, { replace: true })}>
              {PERIODS[k]}
            </button>
          ))}
        </div>
      </div>
      <View period={period} />
    </section>
  );
};

export default StatsPage;
