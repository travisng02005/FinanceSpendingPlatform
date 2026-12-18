import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  api, type Anomaly, type Budget, type Facets, type Forecast, type Patterns, type Recommendation, type Summary, type Transaction,
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { currentMonth, money } from "../format";
import { loadSelection, rangeLabel, saveSelection, toScope, type ScopeSelection } from "../scope";
import { Panel, Unavailable } from "../components/Panel";
import { StatTile } from "../components/StatTile";
import { ScopeBar } from "../components/ScopeBar";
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

const TABLE_LIMIT = 100;

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [selection, setSelection] = useState<ScopeSelection>(loadSelection);
  const [facets, setFacets] = useState<Facets>();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<Summary>();
  const [monthSummary, setMonthSummary] = useState<Summary>();
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [patterns, setPatterns] = useState<Maybe<Patterns>>();
  const [forecast, setForecast] = useState<Maybe<Forecast>>();
  const [anomalies, setAnomalies] = useState<Maybe<Anomaly[]>>();
  const [recs, setRecs] = useState<Maybe<Recommendation[]>>();

  const changeSelection = (s: ScopeSelection) => { setSelection(s); saveSelection(s); };

  // The filter options come from all of the user's data; reload them whenever the data changes.
  const refresh = useCallback(() => { api.facets().then(setFacets); }, []);
  useEffect(refresh, [refresh]);

  const scope = useMemo(() => (facets ? toScope(selection, facets) : undefined), [selection, facets]);

  // Responses can arrive out of order when the selection changes quickly; only the latest load may write.
  const generation = useRef(0);
  useEffect(() => {
    if (!scope) return;
    const gen = ++generation.current;
    const latest = <T,>(set: (v: T) => void) => (v: T) => { if (gen === generation.current) set(v); };
    const settle = <T,>(p: Promise<T>, set: (v: T | null) => void) => p.then(latest(set), () => latest(set)(null));

    for (const set of [setPatterns, setForecast, setAnomalies, setRecs] as ((v: undefined) => void)[]) set(undefined);
    api.transactions(scope, TABLE_LIMIT).then(latest(setTransactions));
    api.summary(scope).then(latest(setSummary));
    // Budgets are monthly, so they track this month whatever period is selected.
    api.summary({ ...scope, from: `${currentMonth()}-01`, to: undefined }).then(latest(setMonthSummary));
    api.budgets().then(latest(setBudgets));
    settle(api.patterns(scope), setPatterns);
    settle(api.forecast(scope, 3), setForecast);
    settle(api.anomalies(scope).then((r) => r.anomalies), setAnomalies);
    settle(api.recommendations(scope).then((r) => r.recommendations), setRecs);
  }, [scope]);

  const now = new Date();
  const monthElapsed = now.getDate() / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const spentThisMonth = Object.fromEntries((monthSummary?.byCategory ?? []).map((c) => [c.category, c.total]));
  const nextForecast = forecast?.forecast[0];
  const totalBudget = budgets.reduce((s, b) => s + b.monthlyLimit, 0);
  const period = rangeLabel(selection);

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
        {facets && <ScopeBar selection={selection} facets={facets} onChange={changeSelection} />}

        <div className="stats span-12">
          <StatTile
            label={`Spent · ${period}`}
            value={summary ? money(summary.total) : "—"}
            note={summary ? `${summary.count.toLocaleString()} transactions · ≈ ${money(summary.perMonth)}/mo` : undefined}
          />
          <StatTile label="Forecast this month" value={nextForecast ? money(nextForecast.predicted) : "—"} />
          <StatTile label="Monthly budget" value={money(totalBudget)} />
          <StatTile label="Unusual transactions" value={anomalies ? String(anomalies.length) : "—"} />
        </div>

        <Panel title="Spending & forecast" subtitle="All months, with a 3-month forecast · follows account & category filters" className="span-8">
          {forecast === undefined ? <p className="muted">Loading…</p> : forecast ? <SpendingForecastChart data={forecast} /> : <Unavailable what="Forecast" />}
        </Panel>

        <Panel title="AI recommendations" subtitle={`Based on your budgets & trends · ${period}`} className="span-4">
          {recs === undefined ? <p className="muted">Loading…</p> : recs ? <Recommendations items={recs} /> : <Unavailable what="Recommendations" />}
        </Panel>

        <Panel title="Spending by category" subtitle={period} className="span-4">
          {summary && summary.byCategory.length === 0 ? <p className="muted small">No spending in this selection.</p> : <CategoryBars data={summary?.byCategory ?? []} />}
        </Panel>

        <Panel title="Budgets" subtitle="This month · tick marks the even-pace point for today" className="span-4">
          <BudgetList budgets={budgets} spent={spentThisMonth} monthElapsed={monthElapsed} />
        </Panel>

        <Panel title="Unusual transactions" subtitle={`Robust z-score per category · ${period}`} className="span-4">
          {anomalies === undefined ? <p className="muted">Loading…</p> : anomalies ? <AnomalyList items={anomalies} /> : <Unavailable what="Anomaly detection" />}
        </Panel>

        <Panel title="Spending by weekday" subtitle={period} className="span-4">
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
          title="Transactions"
          subtitle={
            summary && summary.count > transactions.length
              ? `${period} · latest ${transactions.length} of ${summary.count.toLocaleString()}`
              : period
          }
          className="span-8"
          action={<ImportCsvButton onImported={refresh} />}
        >
          <TransactionTable
            items={transactions}
            onAdd={async (t) => { await api.addTransaction(t); refresh(); }}
            onDelete={async (id) => { await api.deleteTransaction(id); refresh(); }}
          />
        </Panel>
      </main>
    </div>
  );
}
