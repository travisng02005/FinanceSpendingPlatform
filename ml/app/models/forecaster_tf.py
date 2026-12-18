"""TensorFlow forecasting models for comparison against the NumPy baseline.

TensorFlow is imported lazily so the API runs without it installed.
Install with `pip install tensorflow` and run training/compare_forecasters.py.
"""
from __future__ import annotations

import numpy as np


def make_windows(series: np.ndarray, window: int) -> tuple[np.ndarray, np.ndarray]:
    X = np.stack([series[i : i + window] for i in range(len(series) - window)])
    y = series[window:]
    return X[..., None].astype("float32"), y.astype("float32")


def build_lstm(window: int):
    import tensorflow as tf

    model = tf.keras.Sequential([
        tf.keras.layers.Input(shape=(window, 1)),
        tf.keras.layers.LSTM(32),
        tf.keras.layers.Dense(1),
    ])
    model.compile(optimizer="adam", loss="mse")
    return model


def build_dense(window: int):
    import tensorflow as tf

    model = tf.keras.Sequential([
        tf.keras.layers.Input(shape=(window, 1)),
        tf.keras.layers.Flatten(),
        tf.keras.layers.Dense(32, activation="relu"),
        tf.keras.layers.Dense(1),
    ])
    model.compile(optimizer="adam", loss="mse")
    return model


MODELS = {"lstm": build_lstm, "dense": build_dense}
