"""Expense categorisation with PyTorch.

Model: hashed character n-gram bag-of-features -> 2-layer MLP. Small, fast, and good
at merchant strings ("TRADER JOE'S #123" ~ "trader joe's"). Swap in something bigger
(e.g. a fine-tuned sentence encoder) once there is real labelled data.
"""
from __future__ import annotations

import re
import zlib
from pathlib import Path

import numpy as np
import torch
from torch import nn

from app.models.seed_data import SEED_EXAMPLES

N_FEATURES = 2048
ARTIFACT = Path(__file__).resolve().parents[2] / "artifacts" / "classifier.pt"


def featurize(text: str) -> np.ndarray:
    text = re.sub(r"[^a-z0-9& ]", " ", text.lower())
    text = re.sub(r"\d+", "", text).strip()
    vec = np.zeros(N_FEATURES, dtype=np.float32)
    padded = f" {text} "
    grams = [padded[i : i + n] for n in (3, 4) for i in range(len(padded) - n + 1)] + text.split()
    for g in grams:
        vec[zlib.crc32(g.encode()) % N_FEATURES] += 1.0
    norm = np.linalg.norm(vec)
    return vec / norm if norm else vec


class ExpenseClassifier(nn.Module):
    def __init__(self, n_classes: int, hidden: int = 128):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(N_FEATURES, hidden), nn.ReLU(), nn.Dropout(0.2), nn.Linear(hidden, n_classes))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


def train(examples: dict[str, list[str]] = SEED_EXAMPLES, epochs: int = 150, seed: int = 0) -> tuple[ExpenseClassifier, list[str]]:
    torch.manual_seed(seed)
    labels = sorted(examples)
    texts, ys = [], []
    for i, label in enumerate(labels):
        for t in examples[label]:
            texts.append(t)
            ys.append(i)
    X = torch.tensor(np.stack([featurize(t) for t in texts]))
    y = torch.tensor(ys)
    model = ExpenseClassifier(len(labels))
    opt = torch.optim.Adam(model.parameters(), lr=1e-2, weight_decay=1e-4)
    loss_fn = nn.CrossEntropyLoss()
    model.train()
    for _ in range(epochs):
        opt.zero_grad()
        loss = loss_fn(model(X), y)
        loss.backward()
        opt.step()
    model.eval()
    return model, labels


class CategoryPredictor:
    """Loads a trained artifact if present, otherwise trains on the seed set at startup."""

    def __init__(self) -> None:
        if ARTIFACT.exists():
            ckpt = torch.load(ARTIFACT, weights_only=False)
            self.labels = ckpt["labels"]
            self.model = ExpenseClassifier(len(self.labels))
            self.model.load_state_dict(ckpt["state_dict"])
            self.model.eval()
        else:
            self.model, self.labels = train()

    @torch.no_grad()
    def predict(self, merchant: str, description: str = "") -> dict:
        x = torch.tensor(featurize(f"{merchant} {description}")).unsqueeze(0)
        probs = torch.softmax(self.model(x), dim=1)[0]
        top = torch.topk(probs, k=3)
        return {
            "category": self.labels[int(top.indices[0])],
            "confidence": round(float(top.values[0]), 3),
            "alternatives": [
                {"category": self.labels[int(i)], "confidence": round(float(p), 3)} for p, i in zip(top.values[1:], top.indices[1:])
            ],
        }
