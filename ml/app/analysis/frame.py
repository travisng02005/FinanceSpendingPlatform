"""Helpers that turn a list of transactions into NumPy arrays for analysis."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date

import numpy as np

from app.schemas import Transaction


@dataclass
class TxArrays:
    dates: np.ndarray  # datetime64[D]
    amounts: np.ndarray  # float64
    categories: np.ndarray  # str
    merchants: np.ndarray  # str
    ids: np.ndarray  # int (or -1)

    @property
    def months(self) -> np.ndarray:
        return self.dates.astype("datetime64[M]")


def to_arrays(txs: list[Transaction]) -> TxArrays:
    return TxArrays(
        dates=np.array([t.date for t in txs], dtype="datetime64[D]"),
        amounts=np.array([t.amount for t in txs], dtype=float),
        categories=np.array([t.category or "Uncategorized" for t in txs], dtype=object),
        merchants=np.array([t.merchant for t in txs], dtype=object),
        ids=np.array([t.id if t.id is not None else -1 for t in txs], dtype=int),
    )


def monthly_totals(a: TxArrays) -> tuple[np.ndarray, np.ndarray]:
    """Returns (months, totals) with every month between first and last filled in (zeros for gaps)."""
    if a.amounts.size == 0:
        return np.array([], dtype="datetime64[M]"), np.array([])
    months = a.months
    all_months = np.arange(months.min(), months.max() + 1)
    idx = (months - all_months[0]).astype(int)
    totals = np.bincount(idx, weights=a.amounts, minlength=all_months.size)
    return all_months, totals


def current_month() -> np.datetime64:
    return np.datetime64(date.today(), "M")


def month_fraction_elapsed(month: np.datetime64) -> float:
    """How much of `month` has elapsed today (1.0 for past months)."""
    today = np.datetime64(date.today(), "D")
    start = month.astype("datetime64[D]")
    end = (month + 1).astype("datetime64[D]")
    if today >= end:
        return 1.0
    return float((today - start).astype(int) + 1) / float((end - start).astype(int))
