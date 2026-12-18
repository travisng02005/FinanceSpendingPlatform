import type { Recommendation } from "../api/client";

const ICON = { high: "✕", medium: "!", low: "i" } as const;
const LABEL = { high: "High", medium: "Medium", low: "Tip" } as const;

export function Recommendations({ items }: { items: Recommendation[] }) {
  if (!items.length) return <p className="muted small">Nothing to flag — nice work.</p>;
  return (
    <ul className="list">
      {items.map((r, i) => (
        <li key={i} className="list-item">
          <span className={`status-icon sev-${r.severity}`} aria-label={LABEL[r.severity]}>{ICON[r.severity]}</span>
          <div className="grow">
            <div><strong>{r.title}</strong> <span className={`pill sev-${r.severity}`}>{LABEL[r.severity]}</span></div>
            <div className="muted small">{r.detail}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}
