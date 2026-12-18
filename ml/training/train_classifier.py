"""Train the PyTorch expense classifier and save it to artifacts/classifier.pt.

Usage (from ml/):  python -m training.train_classifier [--csv labelled.csv]
CSV columns: merchant,category   (extends the built-in seed set)
"""
import argparse
import csv
from collections import defaultdict

import torch

from app.models.classifier import ARTIFACT, train
from app.models.seed_data import SEED_EXAMPLES


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv", help="extra labelled data: merchant,category")
    parser.add_argument("--epochs", type=int, default=300)
    args = parser.parse_args()

    examples = defaultdict(list, {k: list(v) for k, v in SEED_EXAMPLES.items()})
    if args.csv:
        with open(args.csv) as f:
            for row in csv.DictReader(f):
                examples[row["category"]].append(row["merchant"])

    model, labels = train(dict(examples), epochs=args.epochs)
    ARTIFACT.parent.mkdir(exist_ok=True)
    torch.save({"labels": labels, "state_dict": model.state_dict()}, ARTIFACT)
    print(f"saved {ARTIFACT} ({len(labels)} classes, {sum(map(len, examples.values()))} examples)")


if __name__ == "__main__":
    main()
