import type { Cell, Interval } from "../../booking/schedule";
import "./DailyAvailabilityBar.scss";

interface DailyAvailabilityBarProps {
  cells: Cell[];
  selected: Interval | null;
  onPick: (start: string) => void;
  loading?: boolean;
}

const DailyAvailabilityBar: React.FC<DailyAvailabilityBarProps> = ({ cells, selected, onPick, loading }) => (
  <div className="daily-availability-grid" role="group" aria-label="Godzina rozpoczęcia" aria-busy={loading}>
    {cells.map((c) => {
      const inSelection = !!selected && c.start >= selected.start && c.end <= selected.end;
      return (
        <button
          key={c.start}
          type="button"
          className={["grid-slot", c.free ? "available" : "unavailable", c.free && !c.canStart ? "too-short" : "", inSelection ? "selected" : ""].join(" ")}
          disabled={loading || !c.canStart}
          aria-pressed={selected?.start === c.start}
          title={c.canStart ? undefined : c.free ? "Lekcja tej długości już się tu nie zmieści" : "Termin zajęty"}
          onClick={() => onPick(c.start)}
        >
          <span className="slot-time">{c.start}</span>
        </button>
      );
    })}
  </div>
);

export default DailyAvailabilityBar;
