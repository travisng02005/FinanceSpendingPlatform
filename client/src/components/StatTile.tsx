export function StatTile({ label, value, delta, deltaGood, note }: {
  label: string; value: string; delta?: string; deltaGood?: boolean;
  /** Neutral context under the value, without the good/bad arrow of `delta`. */
  note?: string;
}) {
  return (
    <div className="card stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {delta && <div className={`stat-delta ${deltaGood ? "good" : "bad"}`}>{deltaGood ? "▼" : "▲"} {delta}</div>}
      {note && <div className="stat-note muted small">{note}</div>}
    </div>
  );
}
