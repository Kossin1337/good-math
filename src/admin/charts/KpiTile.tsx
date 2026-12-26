interface Props {
  label: string;
  value: string;
  /** Raw numbers for the comparison; leave out for figures without one. */
  now?: number | null;
  before?: number | null;
  format?: (n: number) => string;
  /** Percent change for amounts, percentage points for rates. */
  mode?: "percent" | "points";
  lowerIsBetter?: boolean;
  note?: string;
  spark?: number[];
}

const Spark: React.FC<{ values: number[] }> = ({ values }) => {
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${((i / Math.max(1, values.length - 1)) * 100).toFixed(1)},${(23 - (v / max) * 21).toFixed(1)}`);
  return (
    <svg className="kpi__spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden>
      <polyline points={pts.join(" ")} />
    </svg>
  );
};

const KpiTile: React.FC<Props> = ({ label, value, now, before, format = String, mode = "percent", lowerIsBetter, note, spark }) => {
  let delta: { text: string; tone: "good" | "bad" | "flat" } | null = null;
  if (now !== undefined && before !== undefined && now !== null && before !== null && (before > 0 || mode === "points")) {
    const diff = mode === "points" ? (now - before) * 100 : ((now - before) / before) * 100;
    const shown = mode === "points" ? Math.round(diff * 10) / 10 : Math.round(diff);
    const better = lowerIsBetter ? shown < 0 : shown > 0;
    delta = {
      text: shown === 0 ? "bez zmian" : `${shown > 0 ? "▲" : "▼"} ${Math.abs(shown).toLocaleString("pl-PL")}${mode === "points" ? " p.p." : "%"}`,
      tone: shown === 0 ? "flat" : better ? "good" : "bad",
    };
  }
  return (
    <div className="kpi" data-testid="kpi">
      <span className="kpi__label">{label}</span>
      <span className="kpi__value">{value}</span>
      <span className="kpi__foot">
        {delta && <b className={`kpi__delta kpi__delta--${delta.tone}`}>{delta.text}</b>}
        {before !== undefined && <span>poprzednio {before === null ? "brak danych" : format(before)}</span>}
        {note && <span>{note}</span>}
      </span>
      {spark && spark.length > 1 && <Spark values={spark} />}
    </div>
  );
};

export default KpiTile;
