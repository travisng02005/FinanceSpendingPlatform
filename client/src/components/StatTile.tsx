export function StatTile({ label, value, delta, deltaGood }: {
  label: string; value: string; delta?: string; deltaGood?: boolean;
}) {
  return (
    <div className="card stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {delta && <div className={`stat-delta ${deltaGood ? "good" : "bad"}`}>{deltaGood ? "▼" : "▲"} {delta}</div>}
    </div>
  );
}
