import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { money } from "../format";

export function WeekdayChart({ data }: { data: { weekday: string; total: number; count: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }} barCategoryGap={6}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        <XAxis dataKey="weekday" stroke="var(--axis)" tick={{ fill: "var(--text-secondary)", fontSize: 12 }} tickLine={false} />
        <YAxis tickFormatter={(v) => money(v)} stroke="none" tick={{ fill: "var(--text-secondary)", fontSize: 12 }} width={64} />
        <Tooltip
          cursor={{ fill: "var(--grid)" }}
          contentStyle={{ background: "var(--surface-1)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--text-primary)" }}
          formatter={(v, _n, item) => [`${money(Number(v))} over ${item.payload.count} transactions`, "Spent"]}
        />
        <Bar dataKey="total" fill="var(--series-1)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
