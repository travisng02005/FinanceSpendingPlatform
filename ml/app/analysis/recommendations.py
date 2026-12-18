"""Budgeting recommendations.

Currently rule-based on top of the statistics. A natural next step is to feed these
stats into an LLM to phrase personalised advice -- keep the numeric logic here either way.
"""
from __future__ import annotations

import numpy as np

from app.analysis.frame import TxArrays, current_month, month_fraction_elapsed
from app.analysis.patterns import category_breakdown, category_trends, recurring_merchants
from app.schemas import Budget


def recommend(a: TxArrays, budgets: list[Budget], monthly_income: float | None) -> list[dict]:
    recs: list[dict] = []
    month = current_month()
    elapsed = month_fraction_elapsed(month)
    this_month = {r["category"]: r["total"] for r in category_breakdown(a, month)}
    recurring = {r["merchant"] for r in recurring_merchants(a)}
    in_month = a.months == month
    is_fixed = np.isin(a.merchants, list(recurring))

    # 1. Budgets on pace to be exceeded. Fixed bills count once; only variable spend is extrapolated.
    for b in budgets:
        spent = this_month.get(b.category, 0.0)
        cat = in_month & (a.categories == b.category)
        fixed = float(a.amounts[cat & is_fixed].sum())
        projected = fixed + (spent - fixed) / max(elapsed, 0.05)
        if b.monthly_limit > 0 and projected > b.monthly_limit * 1.05:
            recs.append({
                "severity": "high" if spent > b.monthly_limit else "medium",
                "title": f"{b.category} is on pace to exceed its budget",
                "detail": f"${spent:,.0f} spent so far; projected ${projected:,.0f} vs a ${b.monthly_limit:,.0f} limit.",
            })

    # 2. Categories trending up quickly.
    for t in category_trends(a):
        if t["pct_change_per_month"] >= 10:
            recs.append({
                "severity": "medium",
                "title": f"{t['category']} spending is climbing",
                "detail": f"Up about {t['pct_change_per_month']:.0f}% per month over the last 3 months.",
            })

    # 3. Savings rate vs the 50/30/20 guideline.
    if monthly_income:
        months = np.unique(a.months[a.months < month])[-3:]
        if months.size:
            avg_spend = float(np.mean([a.amounts[a.months == m].sum() for m in months]))
            savings_rate = 1 - avg_spend / monthly_income
            if savings_rate < 0.2:
                recs.append({
                    "severity": "medium",
                    "title": "Savings rate is below 20%",
                    "detail": f"You save about {savings_rate:.0%} of income. Cutting ${monthly_income * 0.2 - (monthly_income - avg_spend):,.0f}/mo would reach 20%.",
                })

    # 4. Subscriptions review.
    subs = [r for r in recurring_merchants(a) if r["typical_amount"] < 50]
    if subs:
        total = sum(r["typical_amount"] for r in subs)
        recs.append({
            "severity": "low",
            "title": f"Review {len(subs)} recurring charges",
            "detail": f"{', '.join(r['merchant'] for r in subs[:4])} add up to ${total:,.2f}/mo.",
        })

    # 5. Categories without a budget.
    budgeted = {b.category for b in budgets}
    unbudgeted = [c for c, v in this_month.items() if c not in budgeted and v > 0 and c != "Housing"]
    if unbudgeted:
        recs.append({
            "severity": "low",
            "title": "Set budgets for untracked categories",
            "detail": f"No budget for: {', '.join(unbudgeted)}.",
        })

    order = {"high": 0, "medium": 1, "low": 2}
    return sorted(recs, key=lambda r: order[r["severity"]])
