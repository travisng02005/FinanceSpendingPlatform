"""Anomaly detection for unusual transactions using a robust (median/MAD) z-score per category."""
from __future__ import annotations

import numpy as np

from app.analysis.frame import TxArrays

MAD_SCALE = 1.4826  # makes MAD comparable to std for normal data


def detect_anomalies(a: TxArrays, threshold: float = 3.5, min_history: int = 8) -> list[dict]:
    results = []
    for c in np.unique(a.categories):
        mask = a.categories == c
        amts = a.amounts[mask]
        if amts.size < min_history:
            continue
        median = np.median(amts)
        mad = np.median(np.abs(amts - median)) * MAD_SCALE
        if mad == 0:
            continue
        z = (amts - median) / mad
        for i in np.where(z > threshold)[0]:
            idx = np.where(mask)[0][i]
            results.append({
                "id": int(a.ids[idx]),
                "date": str(a.dates[idx]),
                "merchant": str(a.merchants[idx]),
                "category": str(c),
                "amount": round(float(amts[i]), 2),
                "typical_amount": round(float(median), 2),
                "score": round(float(z[i]), 1),
                "reason": f"{amts[i] / median:.1f}x the typical {c} transaction",
            })
    return sorted(results, key=lambda r: r["date"], reverse=True)
