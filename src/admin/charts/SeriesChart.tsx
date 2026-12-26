import { useEffect, useRef, useState } from "react";
import { niceTicks } from "./scale";

export interface Series {
  name: string;
  color: string; // CSS colour, usually a --viz-* token
  values: (number | null)[];
  context?: boolean; // comparison line: thinner, no fill
}

interface Props {
  kind: "line" | "columns";
  labels: string[]; // axis labels, one per position
  tips?: string[]; // longer labels for the tooltip
  series: Series[];
  format: (n: number) => string;
  formatAxis?: (n: number) => string;
  integer?: boolean;
  label: string; // accessible description
  height?: number;
  partialLast?: boolean; // the last position is still in progress: dashed line / faded column
}

const PAD = { top: 12, right: 10, bottom: 24 };

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Column with a rounded top and a square foot on the baseline. */
const column = (x: number, y: number, w: number, base: number) => {
  const r = Math.min(4, w / 2, base - y);
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
};

const SeriesChart: React.FC<Props> = ({ kind, labels, tips = labels, series, format, formatAxis = format, integer = false, label, height = 220, partialLast = false }) => {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const n = labels.length;

  const max = Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0)));
  const ticks = niceTicks(max, integer);
  const top = ticks[ticks.length - 1];
  const axisLabels = ticks.map(formatAxis);
  const left = Math.max(...axisLabels.map((t) => t.length)) * 7 + 10;
  const plotW = Math.max(0, width - left - PAD.right);
  const base = height - PAD.bottom;
  const band = plotW / Math.max(1, n);
  const x = (i: number) => left + band * (i + 0.5);
  const y = (v: number) => base - (v / top) * (base - PAD.top);

  // show as many labels as fit, always including the most recent one
  const longest = Math.max(...labels.map((l) => l.length)) * 6.5 + 14;
  const every = Math.max(1, Math.ceil(longest / Math.max(1, band)));
  const barW = Math.max(2, Math.min(24, (band * 0.7 - 2 * (series.length - 1)) / series.length));
  const groupW = barW * series.length + 2 * (series.length - 1);

  const onMove = (e: React.PointerEvent) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setActive(Math.max(0, Math.min(n - 1, Math.floor((px - left) / band))));
  };
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    setActive((a) => Math.max(0, Math.min(n - 1, (a ?? (step > 0 ? -1 : n)) + step)));
  };

  const paths = (values: (number | null)[], from = 0, to = n) => {
    const pts = values.slice(from, to).map((v, i) => (v === null ? null : `${x(i + from).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean);
    return pts.length ? `M${pts.join("L")}` : "";
  };

  return (
    <div className="series-chart">
      {series.length > 1 && (
        <ul className="legend">
          {series.map((s) => (
            <li key={s.name}>
              <i className={kind === "line" ? "key-line" : "key-box"} style={{ background: s.color }} />
              {s.name}
            </li>
          ))}
        </ul>
      )}
      <div
        ref={ref}
        className="series-chart__plot"
        style={{ height }}
        tabIndex={0}
        role="group"
        aria-label={`${label}. Strzałki w lewo i w prawo przełączają punkty.`}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setActive(null)}
        onFocus={() => setActive((a) => a ?? n - 1)}
        onBlur={() => setActive(null)}
        onKeyDown={onKey}
      >
        {width > 0 && (
          <svg width={width} height={height} aria-hidden>
            {ticks.map((t, i) => (
              <g key={t}>
                <line x1={left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className={t === 0 ? "axis" : "grid"} />
                <text x={left - 8} y={y(t)} dy="0.32em" textAnchor="end">
                  {axisLabels[i]}
                </text>
              </g>
            ))}
            {labels.map((l, i) =>
              (n - 1 - i) % every === 0 ? (
                <text key={i} x={Math.min(x(i), width - (l.length * 6) / 2)} y={height - 6} textAnchor="middle">
                  {l}
                </text>
              ) : null
            )}

            {kind === "line" && active !== null && <line className="crosshair" x1={x(active)} x2={x(active)} y1={PAD.top} y2={base} />}
            {kind === "columns" && active !== null && <rect className="band" x={x(active) - band / 2} y={PAD.top} width={band} height={base - PAD.top} />}

            {kind === "line" &&
              // comparison lines go underneath
              [...series].sort((a, b) => Number(!!b.context) - Number(!!a.context)).map((s) => (
                <g key={s.name}>
                  {!s.context && n > 1 && (
                    <path d={`${paths(s.values)}L${x(n - 1)},${base}L${x(0)},${base}Z`} fill={s.color} opacity={0.1} />
                  )}
                  <path
                    d={paths(s.values, 0, partialLast && !s.context ? n - 1 : n)}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={s.context ? 1.5 : 2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {partialLast && !s.context && (
                    <path d={paths(s.values, n - 2, n)} fill="none" stroke={s.color} strokeWidth={2} strokeDasharray="3 4" />
                  )}
                  {active !== null && s.values[active] !== null && (
                    <circle cx={x(active)} cy={y(s.values[active]!)} r={4.5} fill={s.color} className="dot" />
                  )}
                </g>
              ))}

            {kind === "columns" &&
              series.map((s, si) =>
                s.values.map((v, i) =>
                  v ? (
                    <path
                      key={`${si}-${i}`}
                      d={column(x(i) - groupW / 2 + si * (barW + 2), y(v), barW, base)}
                      fill={s.color}
                      opacity={partialLast && i === n - 1 ? 0.6 : 1}
                    />
                  ) : null
                )
              )}
          </svg>
        )}
        {active !== null && width > 0 && (
          <div
            className="chart-tip"
            role="status"
            style={x(active) > width / 2 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }}
          >
            <span className="chart-tip__title">{tips[active]}</span>
            {series.map((s) => (
              <span key={s.name} className="chart-tip__row">
                <i className="key-line" style={{ background: s.color }} />
                <b>{s.values[active] === null ? "—" : format(s.values[active]!)}</b> {s.name}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default SeriesChart;
