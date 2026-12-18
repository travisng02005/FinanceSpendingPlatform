import { Router, type Response } from "express";
import { db } from "../db/index.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { callMl } from "../services/mlClient.js";
import { getSpendingTransactions } from "../services/transactions.js";

/**
 * Analytics endpoints. Each one loads the user's transactions and delegates
 * the number-crunching to the Python ML service.
 */
export const insightsRouter = Router();
insightsRouter.use(requireAuth);

async function proxy(res: Response, path: string, body: unknown) {
  try {
    res.json(await callMl(path, body));
  } catch (err) {
    res.status(503).json({ error: "ML service unavailable", detail: (err as Error).message });
  }
}

insightsRouter.get("/patterns", async (req: AuthedRequest, res) => {
  proxy(res, "/patterns", { transactions: await getSpendingTransactions(req.userId!) });
});

insightsRouter.get("/forecast", async (req: AuthedRequest, res) => {
  const months = Math.min(Number(req.query.months ?? 3), 12);
  proxy(res, "/forecast", { transactions: await getSpendingTransactions(req.userId!), horizon_months: months });
});

insightsRouter.get("/anomalies", async (req: AuthedRequest, res) => {
  proxy(res, "/anomalies", { transactions: await getSpendingTransactions(req.userId!) });
});

insightsRouter.get("/recommendations", async (req: AuthedRequest, res) => {
  const [transactions, budgets, user] = await Promise.all([
    getSpendingTransactions(req.userId!),
    db().query("SELECT category, monthly_limit FROM budgets WHERE user_id = $1", [req.userId]),
    db().query("SELECT monthly_income FROM users WHERE id = $1", [req.userId]),
  ]);
  proxy(res, "/recommendations", {
    transactions,
    budgets: budgets.rows.map((b) => ({ category: b.category, monthly_limit: Number(b.monthly_limit) })),
    monthly_income: user.rows[0]?.monthly_income ? Number(user.rows[0].monthly_income) : null,
  });
});
