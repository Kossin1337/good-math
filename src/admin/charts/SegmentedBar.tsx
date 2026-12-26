export interface Segment {
  key: string;
  name: string;
  value: number;
  color: string;
}

/** Thin bar showing how one whole splits, with the figures listed underneath. */
const SegmentedBar: React.FC<{ segments: Segment[]; format: (n: number) => string }> = ({ segments, format }) => {
  const total = segments.reduce((n, s) => n + s.value, 0);
  return (
    <div className="segmented">
      <div className="segmented__bar" aria-hidden>
        {segments.map((s) => (s.value > 0 ? <i key={s.key} style={{ flexGrow: s.value, background: s.color }} /> : null))}
      </div>
      <ul>
        {segments.map((s) => (
          <li key={s.key}>
            <i className="key-box" style={{ background: s.color }} />
            <span>{s.name}</span>
            <b>{format(s.value)}</b>
            <small>{total ? `${Math.round((s.value / total) * 100)}%` : "—"}</small>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default SegmentedBar;
