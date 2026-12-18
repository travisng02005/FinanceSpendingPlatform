from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _txs():
    today = date.today().replace(day=1)
    txs = []
    for m in range(6):
        d = today - timedelta(days=30 * m + 5)
        for i in range(10):
            txs.append({"id": len(txs), "date": d.isoformat(), "merchant": "Safeway", "amount": 50 + i, "category": "Groceries"})
    txs.append({"id": 999, "date": today.isoformat(), "merchant": "Safeway", "amount": 900, "category": "Groceries"})
    return txs


def test_categorize_known_merchant():
    r = client.post("/categorize", json={"merchant": "Trader Joe's #552"}).json()
    assert r["category"] == "Groceries"


def test_anomaly_flags_outlier():
    r = client.post("/anomalies", json={"transactions": _txs()}).json()
    assert [a["id"] for a in r["anomalies"]] == [999]


def test_forecast_shape():
    r = client.post("/forecast", json={"transactions": _txs(), "horizon_months": 2}).json()
    assert len(r["forecast"]) == 2
