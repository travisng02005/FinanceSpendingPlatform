import type { Budget } from "../api/client";
import { money } from "../format";

export function BudgetList({ budgets, spent, monthElapsed }: {
  budgets: Budget[]; spent: Record<string, number>; monthElapsed: number;
}) {
  return (
    <ul className="budgets">
      {budgets.map((b) => {
        const s = spent[b.category] ?? 0;
        const pct = b.monthlyLimit ? s / b.monthlyLimit : 0;
        const status = pct > 1 ? "critical" : pct > monthElapsed + 0.1 ? "warning" : "good";
        const label = status === "critical" ? "Over budget" : status === "warning" ? "Ahead of pace" : "On track";
        const icon = status === "critical" ? "✕" : status === "warning" ? "!" : "✓";
        return (
          <li key={b.category}>
            <div className="budget-row">
              <span>{b.category}</span>
              <span className="muted small tabular">{money(s)} / {money(b.monthlyLimit)}</span>
            </div>
            <div className="meter">
              <span className={`meter-fill ${status}`} style={{ width: `${Math.min(pct, 1) * 100}%` }} />
              <span className="meter-pace" style={{ left: `${monthElapsed * 100}%` }} title="Where you'd be at an even pace" />
            </div>
            <div className={`status-label ${status}`}><span className="status-icon">{icon}</span>{label}</div>
          </li>
        );
      })}
    </ul>
  );
}
