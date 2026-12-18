"""Spending pattern recognition with NumPy: category mix, weekday habits, recurring charges, trends."""
from __future__ import annotations

import numpy as np

from app.analysis.frame import TxArrays, monthly_totals

WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def category_breakdown(a: TxArrays, month: np.datetime64 | None = None) -> list[dict]:
    mask = np.ones(a.amounts.size, bool) if month is None else (a.months == month)
    cats, inv = np.unique(a.categories[mask], return_inverse=True)
    totals = np.bincount(inv, weights=a.amounts[mask], minlength=cats.size) if cats.size else np.array([])
    order = np.argsort(-totals)
    return [{"category": str(cats[i]), "total": round(float(totals[i]), 2)} for i in order]


def weekday_profile(a: TxArrays) -> list[dict]:
    # 1970-01-01 was a Thursday -> shift so Monday == 0
    dow = (a.dates.astype(int) + 3) % 7
    totals = np.bincount(dow, weights=a.amounts, minlength=7)
    counts = np.bincount(dow, minlength=7)
    return [
        {"weekday": WEEKDAYS[i], "total": round(float(totals[i]), 2), "count": int(counts[i])}
        for i in range(7)
    ]


def recurring_merchants(a: TxArrays, min_months: int = 3, max_cv: float = 0.1) -> list[dict]:
    """Merchants charged in >= min_months distinct months with near-constant amounts (likely subscriptions/bills)."""
    out = []
    for m in np.unique(a.merchants):
        mask = a.merchants == m
        n_months = np.unique(a.months[mask]).size
        amts = a.amounts[mask]
        cv = float(amts.std() / amts.mean()) if amts.mean() else 1.0
        if n_months >= min_months and cv <= max_cv:
            out.append({"merchant": str(m), "typical_amount": round(float(np.median(amts)), 2), "months_seen": int(n_months)})
    return sorted(out, key=lambda r: -r["typical_amount"])


def monthly_series(a: TxArrays) -> list[dict]:
    months, totals = monthly_totals(a)
    return [{"month": str(m), "total": round(float(t), 2)} for m, t in zip(months, totals)]


def category_trends(a: TxArrays, window: int = 3) -> list[dict]:
    """Slope of monthly spend per category over the last `window` complete months, as % change per month."""
    months, _ = monthly_totals(a)
    if months.size < window + 1:
        return []
    recent = months[-(window + 1):-1]  # last complete months
    out = []
    for c in np.unique(a.categories):
        series = np.array([a.amounts[(a.categories == c) & (a.months == m)].sum() for m in recent])
        if series.mean() <= 0:
            continue
        slope = np.polyfit(np.arange(window), series, 1)[0]
        out.append({"category": str(c), "pct_change_per_month": round(float(slope / series.mean() * 100), 1)})
    return sorted(out, key=lambda r: -r["pct_change_per_month"])


def summarize_patterns(a: TxArrays) -> dict:
    return {
        "monthly": monthly_series(a),
        "by_category": category_breakdown(a),
        "by_weekday": weekday_profile(a),
        "recurring": recurring_merchants(a),
        "trends": category_trends(a),
    }
