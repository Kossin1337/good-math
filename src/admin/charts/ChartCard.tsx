import { useId, useState } from "react";
import "./charts.scss";

export interface TableData {
  head: string[];
  rows: (string | number)[][];
}

interface Props {
  title: string;
  hint?: string;
  table?: TableData;
  empty?: string | false; // message shown instead of the chart when there is nothing to plot
  wide?: boolean;
  children: React.ReactNode;
}

/** Card around a chart. Every chart can be switched to a plain table with the same numbers. */
const ChartCard: React.FC<Props> = ({ title, hint, table, empty, wide, children }) => {
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  return (
    <section className={`chart-card ${wide ? "chart-card--wide" : ""}`} aria-labelledby={id}>
      <header className="chart-card__head">
        <div>
          <h3 id={id}>{title}</h3>
          {hint && <p className="admin-muted">{hint}</p>}
        </div>
        {table && !empty && (
          <button type="button" className="chart-card__toggle" onClick={() => setAsTable((v) => !v)}>
            {asTable ? "Wykres" : "Tabela"}
          </button>
        )}
      </header>
      {empty ? (
        <p className="chart-empty">{empty}</p>
      ) : asTable && table ? (
        <div className="chart-table-wrap" tabIndex={0} role="region" aria-label={`${title}: tabela`}>
          <table className="chart-table">
            <thead>
              <tr>
                {table.head.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
};

export default ChartCard;
