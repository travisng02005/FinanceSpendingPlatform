"""Compare the NumPy baseline against TensorFlow forecasters on a monthly series.

Usage (from ml/):  python -m training.compare_forecasters
Uses a synthetic series until real data is wired in (TODO: load from Postgres).
"""
import numpy as np

from app.models.forecaster_tf import MODELS, make_windows


def synthetic_series(n: int = 36, seed: int = 0) -> np.ndarray:
    rng = np.random.default_rng(seed)
    t = np.arange(n)
    return 3000 + 25 * t + 250 * np.sin(2 * np.pi * t / 12) + rng.normal(0, 120, n)


def main(window: int = 6, test: int = 6):
    series = synthetic_series()
    mu, sd = series.mean(), series.std()
    z = (series - mu) / sd
    X, y = make_windows(z, window)
    Xtr, ytr, Xte, yte = X[:-test], y[:-test], X[-test:], y[-test:]

    # Baseline: linear trend fitted on the training part of the series.
    train_part = series[: len(series) - test]
    coef = np.polyfit(np.arange(train_part.size), train_part, 1)
    base_pred = np.polyval(coef, np.arange(len(series) - test, len(series)))
    print(f"numpy_linear_trend  MAE = {np.mean(np.abs(base_pred - series[-test:])):.1f}")

    for name, build in MODELS.items():
        model = build(window)
        model.fit(Xtr, ytr, epochs=200, verbose=0)
        pred = model.predict(Xte, verbose=0).ravel() * sd + mu
        print(f"tf_{name:<16} MAE = {np.mean(np.abs(pred - series[-test:])):.1f}")


if __name__ == "__main__":
    main()
