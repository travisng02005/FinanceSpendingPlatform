import { money } from "../format";

/** Horizontal bars, one hue (magnitude), with direct value labels. Plain HTML keeps it accessible. */
export function CategoryBars({ data }: { data: { category: string; total: number }[] }) {
  const max = Math.max(...data.map((d) => d.total), 1);
  return (
    <ul className="hbars">
      {data.map((d) => (
        <li key={d.category} title={`${d.category}: ${money(d.total, 2)}`}>
          <span className="hbar-label">{d.category}</span>
          <span className="hbar-track"><span className="hbar-fill" style={{ width: `${(d.total / max) * 100}%` }} /></span>
          <span className="hbar-value">{money(d.total)}</span>
        </li>
      ))}
    </ul>
  );
}
