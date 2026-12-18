from pydantic import BaseModel


class Transaction(BaseModel):
    id: int | None = None
    date: str  # YYYY-MM-DD
    merchant: str
    description: str | None = None
    amount: float
    category: str | None = None


class TransactionsIn(BaseModel):
    transactions: list[Transaction]


class ForecastIn(TransactionsIn):
    horizon_months: int = 3


class Budget(BaseModel):
    category: str
    monthly_limit: float


class RecommendationsIn(TransactionsIn):
    budgets: list[Budget] = []
    monthly_income: float | None = None


class CategorizeIn(BaseModel):
    merchant: str
    description: str = ""
    amount: float = 0.0
