"""FastAPI service exposing the ML / statistics features to the Express API."""
from fastapi import FastAPI

from app.analysis.anomaly import detect_anomalies
from app.analysis.frame import to_arrays
from app.analysis.patterns import summarize_patterns
from app.analysis.recommendations import recommend
from app.models.classifier import CategoryPredictor
from app.models.forecaster import forecast_monthly
from app.schemas import CategorizeIn, ForecastIn, RecommendationsIn, TransactionsIn

app = FastAPI(title="Finance ML Service", version="0.1.0")
predictor = CategoryPredictor()


@app.get("/health")
def health():
    return {"ok": True, "classifier_labels": predictor.labels}


@app.post("/categorize")
def categorize(body: CategorizeIn):
    return predictor.predict(body.merchant, body.description)


@app.post("/patterns")
def patterns(body: TransactionsIn):
    return summarize_patterns(to_arrays(body.transactions))


@app.post("/forecast")
def forecast(body: ForecastIn):
    return forecast_monthly(to_arrays(body.transactions), body.horizon_months)


@app.post("/anomalies")
def anomalies(body: TransactionsIn):
    return {"anomalies": detect_anomalies(to_arrays(body.transactions))}


@app.post("/recommendations")
def recommendations(body: RecommendationsIn):
    return {"recommendations": recommend(to_arrays(body.transactions), body.budgets, body.monthly_income)}
