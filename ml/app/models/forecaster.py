"""Monthly expense forecasting -- NumPy baseline.

Linear trend fitted on complete months + residual std for a prediction interval.
This is the baseline to beat; app/models/forecaster_tf.py holds the TensorFlow
models to compare against it (see training/compare_forecasters.py).
"""
from __future__ import annotations

import numpy as np

from app.analysis.frame import TxArrays, current_month, monthly_totals


def forecast_monthly(a: TxArrays, horizon: int = 3) -> dict:
    months, totals = monthly_totals(a)
    cur = current_month()
    complete = months < cur
    hist_m, hist_t = months[complete], totals[complete]
    if hist_t.size < 3:
        return {"model": "insufficient_data", "history": [], "forecast": []}

    x = np.arange(hist_t.size)
    slope, intercept = np.polyfit(x, hist_t, 1)
    resid_std = float(np.std(hist_t - (slope * x + intercept), ddof=1)) if hist_t.size > 2 else 0.0

    future_x = np.arange(hist_t.size, hist_t.size + horizon)
    preds = slope * future_x + intercept
    future_m = np.arange(cur, cur + horizon)
    return {
        "model": "numpy_linear_trend",
        "history": [{"month": str(m), "total": round(float(t), 2)} for m, t in zip(hist_m, hist_t)],
        "forecast": [
            {
                "month": str(m),
                "predicted": round(float(p), 2),
                "lower": round(float(p - 1.96 * resid_std), 2),
                "upper": round(float(p + 1.96 * resid_std), 2),
            }
            for m, p in zip(future_m, preds)
        ],
    }
