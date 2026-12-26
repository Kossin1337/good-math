import { useState } from "react";
import { WEEKDAYS } from "../data/dates";

interface Props {
  data: number[][]; // [weekday][column]
  columns: string[]; // axis label per column ("" to skip)
  describe: (day: string, col: number, value: number) => string;
  label: string;
}

const STEPS = 5;

/** Weekday × hour grid. One green ramp, darker = less; hovering or tapping a cell reads it out below. */
const Heatmap: React.FC<Props> = ({ data, columns, describe, label }) => {
  const [active, setActive] = useState<[number, number] | null>(null);
  const max = Math.max(...data.flat());
  const step = (v: number) => (v <= 0 || max <= 0 ? 0 : Math.max(1, Math.ceil((v / max) * STEPS)));

  let peak: [number, number] = [0, 0];
  data.forEach((row, d) => row.forEach((v, c) => v > data[peak[0]][peak[1]] && (peak = [d, c])));
  const [d, c] = active ?? peak;

  return (
    <div className="heatmap" role="group" aria-label={label}>
      <div className="heatmap__grid" style={{ gridTemplateColumns: `2.2rem repeat(${columns.length}, minmax(0, 1fr))` }} onPointerLeave={() => setActive(null)}>
        {data.map((row, di) => [
          <span key={`l${di}`} className="heatmap__day">
            {WEEKDAYS[di]}
          </span>,
          ...row.map((v, ci) => (
            <i
              key={`${di}-${ci}`}
              className={`heat heat--${step(v)} ${active && d === di && c === ci ? "is-active" : ""}`}
              onPointerEnter={() => setActive([di, ci])}
              onPointerDown={() => setActive([di, ci])}
            />
          )),
        ])}
        <span />
        {columns.map((l, i) => (
          <span key={i} className="heatmap__hour">
            {l}
          </span>
        ))}
      </div>
      <p className="heatmap__readout">
        {!active && <span>Najwięcej: </span>}
        {describe(WEEKDAYS[d], c, data[d][c])}
      </p>
      <div className="heatmap__scale" aria-hidden>
        mniej
        {Array.from({ length: STEPS + 1 }, (_, i) => (
          <i key={i} className={`heat heat--${i}`} />
        ))}
        więcej
      </div>
    </div>
  );
};

export default Heatmap;
