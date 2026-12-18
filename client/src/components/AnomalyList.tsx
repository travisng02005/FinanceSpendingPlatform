import type { Anomaly } from "../api/client";
import { money } from "../format";

export function AnomalyList({ items }: { items: Anomaly[] }) {
  if (!items.length) return <p className="muted small">No unusual transactions detected.</p>;
  return (
    <ul className="list">
      {items.slice(0, 5).map((a) => (
        <li key={a.id} className="list-item">
          <span className="status-icon critical-bg" aria-label="Unusual">!</span>
          <div className="grow">
            <div><strong>{a.merchant}</strong> <span className="muted small">· {a.category} · {a.date}</span></div>
            <div className="muted small">{a.reason} (typical {money(a.typical_amount)})</div>
          </div>
          <strong className="tabular">{money(a.amount, 2)}</strong>
        </li>
      ))}
    </ul>
  );
}
