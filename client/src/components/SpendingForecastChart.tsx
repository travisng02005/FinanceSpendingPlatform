import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Forecast } from "../api/client";
import { money, monthLabel } from "../format";

interface Row { month: string; actual?: number; predicted?: number; band?: [number, number] }

export function SpendingForecastChart({ data }: { data: Forecast }) {
  const rows: Row[] = data.history.map((h) => ({ month: h.month, actual: h.total }));
  // Join the forecast line to the last actual point so the two read as one continuous series.
  if (rows.length) rows[rows.length - 1].predicted = rows[rows.length - 1].actual;
  for (const f of data.forecast) rows.push({ month: f.month, predicted: f.predicted, band: [Math.max(0, f.lower), f.upper] });

  return (
    <>
      <div className="legend" aria-hidden>
        <span><i className="swatch line s1" />Actual</span>
        <span><i className="swatch line s1 dashed" />Forecast</span>
        <span><i className="swatch band" />95% interval</span>
      </div>
      <ResponsiveContainer width="100%" height={260}>
        <ComposedChart data={rows} margin={{ top: 8, right: 16, bottom: 0, left: 8 }}>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="month" tickFormatter={monthLabel} stroke="var(--axis)" tick={{ fill: "var(--text-secondary)", fontSize: 12 }} tickLine={false} />
          <YAxis
            domain={[(min: number) => Math.floor((min * 0.9) / 100) * 100, (max: number) => Math.ceil((max * 1.05) / 100) * 100]}
            tickFormatter={(v) => money(v)} stroke="none" tick={{ fill: "var(--text-secondary)", fontSize: 12 }} width={64} />
          <Tooltip
            cursor={{ stroke: "var(--axis)" }}
            contentStyle={{ background: "var(--surface-1)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--text-primary)" }}
            labelFormatter={(m) => monthLabel(String(m)) + " " + String(m).slice(0, 4)}
            formatter={(v, name) => {
              if (name === "band") { const [lo, hi] = v as unknown as [number, number]; return [`${money(lo)} – ${money(hi)}`, "Interval"]; }
              return [money(Number(v)), name === "actual" ? "Actual" : "Forecast"];
            }}
          />
          <Area dataKey="band" stroke="none" fill="var(--series-1)" fillOpacity={0.12} isAnimationActive={false} />
          <Line dataKey="actual" stroke="var(--series-1)" strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: "var(--surface-1)", fill: "var(--series-1)" }} isAnimationActive={false} />
          <Line dataKey="predicted" stroke="var(--series-1)" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
      <p className="muted small">Model: {data.model}</p>
    </>
  );
}
