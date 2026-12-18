import { useCallback, useEffect, useState } from "react";
import { api, type Anomaly, type Budget, type Forecast, type Patterns, type Recommendation, type Transaction } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { currentMonth, money } from "../format";
import { Panel, Unavailable } from "../components/Panel";
import { StatTile } from "../components/StatTile";
import { SpendingForecastChart } from "../components/SpendingForecastChart";
import { CategoryBars } from "../components/CategoryBars";
import { WeekdayChart } from "../components/WeekdayChart";
import { BudgetList } from "../components/BudgetList";
import { AnomalyList } from "../components/AnomalyList";
import { Recommendations } from "../components/Recommendations";
import { TransactionTable } from "../components/TransactionTable";
import { ImportCsvButton } from "../components/ImportCsvButton";

// null = failed to load (ML service down), undefined = still loading
type Maybe<T> = T | null | undefined;

const settle = <T,>(p: Promise<T>, set: (v: T | null) => void) => p.then(set).catch(() => set(null));

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [monthTx, setMonthTx] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [patterns, setPatterns] = useState<Maybe<Patterns>>();
  const [forecast, setForecast] = useState<Maybe<Forecast>>();
  const [anomalies, setAnomalies] = useState<Maybe<Anomaly[]>>();
  const [recs, setRecs] = useState<Maybe<Recommendation[]>>();

  const load = useCallback(() => {
    api.transactions(500).then((all) => {
      setTransactions(all.slice(0, 25));
      // Money sent to people (Zelle, Venmo, ...) stays in the table but isn't counted as spending.
      setMonthTx(all.filter((t) => t.date.startsWith(currentMonth()) && t.category !== "Transfers"));
    });
    api.budgets().then(setBudgets);
    settle(api.patterns(), setPatterns);
    settle(api.forecast(3), setForecast);
    settle(api.anomalies().then((r) => r.anomalies), setAnomalies);
    settle(api.recommendations().then((r) => r.recommendations), setRecs);
  }, []);

  useEffect(load, [load]);

  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const monthElapsed = now.getDate() / daysInMonth;
  const spentThisMonth = monthTx.reduce((s, t) => s + t.amount, 0);
  const spentByCategory = monthTx.reduce<Record<string, number>>((acc, t) => {
    const c = t.category ?? "Uncategorized";
    acc[c] = (acc[c] ?? 0) + t.amount;
    return acc;
  }, {});
  const categoryRows = Object.entries(spentByCategory).map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total);
  const lastMonth = forecast?.history.at(-1)?.total;
  const nextForecast = forecast?.forecast[0];
  const totalBudget = budgets.reduce((s, b) => s + b.monthlyLimit, 0);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">Spendwise</div>
        <div className="topbar-right">
          <span className="muted">Hi, {user?.name}</span>
          <button className="btn" onClick={logout}>Sign out</button>
        </div>
      </header>

      <main className="grid">
        <div className="stats span-12">
          <StatTile
            label="Spent this month"
            value={money(spentThisMonth)}
            delta={lastMonth ? `${Math.round(monthElapsed * 100)}% of month elapsed · last month ${money(lastMonth)}` : undefined}
            deltaGood={lastMonth ? spentThisMonth / monthElapsed < lastMonth : undefined}
          />
          <StatTile label="Forecast this month" value={nextForecast ? money(nextForecast.predicted) : "—"} />
          <StatTile label="Monthly budget" value={money(totalBudget)} />
          <StatTile label="Unusual transactions" value={anomalies ? String(anomalies.length) : "—"} />
        </div>

        <Panel title="Spending & forecast" subtitle="Monthly totals with a 3-month forecast" className="span-8">
          {forecast === undefined ? <p className="muted">Loading…</p> : forecast ? <SpendingForecastChart data={forecast} /> : <Unavailable what="Forecast" />}
        </Panel>

        <Panel title="AI recommendations" subtitle="Based on your budgets & trends" className="span-4">
          {recs === undefined ? <p className="muted">Loading…</p> : recs ? <Recommendations items={recs} /> : <Unavailable what="Recommendations" />}
        </Panel>

        <Panel title="This month by category" className="span-4">
          <CategoryBars data={categoryRows} />
        </Panel>

        <Panel title="Budgets" subtitle="Tick marks the even-pace point for today" className="span-4">
          <BudgetList budgets={budgets} spent={spentByCategory} monthElapsed={monthElapsed} />
        </Panel>

        <Panel title="Unusual transactions" subtitle="Robust z-score per category" className="span-4">
          {anomalies === undefined ? <p className="muted">Loading…</p> : anomalies ? <AnomalyList items={anomalies} /> : <Unavailable what="Anomaly detection" />}
        </Panel>

        <Panel title="Spending by weekday" subtitle="All time" className="span-4">
          {patterns ? <WeekdayChart data={patterns.by_weekday} /> : patterns === null ? <Unavailable what="Patterns" /> : <p className="muted">Loading…</p>}
          {patterns && patterns.recurring.length > 0 && (
            <>
              <h3 className="small-head">Recurring charges</h3>
              <ul className="recurring">
                {patterns.recurring.map((r) => (
                  <li key={r.merchant}><span>{r.merchant}</span><span className="tabular">{money(r.typical_amount, 2)}/mo</span></li>
                ))}
              </ul>
            </>
          )}
        </Panel>

        <Panel
          title="Recent transactions"
          subtitle="Import a Chase or Capital One CSV export"
          className="span-8"
          action={<ImportCsvButton onImported={load} />}
        >
          <TransactionTable
            items={transactions}
            onAdd={async (t) => { await api.addTransaction(t); load(); }}
            onDelete={async (id) => { await api.deleteTransaction(id); load(); }}
          />
        </Panel>
      </main>
    </div>
  );
}
