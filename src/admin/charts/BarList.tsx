export interface BarRow {
  key: string;
  label: React.ReactNode;
  value: number;
  text: string; // number at the end of the bar
  note?: string; // secondary line under the label
}

/** Ranked horizontal bars: name, bar, number. `max` lets shares be drawn against a whole. */
const BarList: React.FC<{ rows: BarRow[]; max?: number }> = ({ rows, max }) => {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="bar-list">
      {rows.map((r) => (
        <li key={r.key}>
          <span className="bar-list__label">
            {r.label}
            {r.note && <small>{r.note}</small>}
          </span>
          <span className="bar-list__track">
            <i style={{ width: `${Math.min(100, (r.value / Math.max(top, 1e-9)) * 100)}%` }} />
          </span>
          <span className="bar-list__value">{r.text}</span>
        </li>
      ))}
    </ul>
  );
};

export default BarList;
