import { Router, type Response } from "express";
import { db } from "../db/index.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { callMl } from "../services/mlClient.js";
import { getScopedTransactions, parseScope } from "../services/transactions.js";

/**
 * Analytics endpoints. Each one loads the user's transactions within the requested scope (see
 * services/transactions.ts) and delegates the number-crunching to the Python ML service.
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
  proxy(res, "/patterns", { transactions: await getScopedTransactions(req.userId!, parseScope(req.query)) });
});

insightsRouter.get("/forecast", async (req: AuthedRequest, res) => {
  const months = Math.min(Number(req.query.months ?? 3), 12);
  // The selected period would starve the model of history, so only account and category filters apply.
  const transactions = await getScopedTransactions(req.userId!, parseScope(req.query), { dates: false });
  proxy(res, "/forecast", { transactions, horizon_months: months });
});

insightsRouter.get("/anomalies", async (req: AuthedRequest, res) => {
  proxy(res, "/anomalies", { transactions: await getScopedTransactions(req.userId!, parseScope(req.query)) });
});

insightsRouter.get("/recommendations", async (req: AuthedRequest, res) => {
  const [transactions, budgets, user] = await Promise.all([
    getScopedTransactions(req.userId!, parseScope(req.query)),
    db().query("SELECT category, monthly_limit FROM budgets WHERE user_id = $1", [req.userId]),
    db().query("SELECT monthly_income FROM users WHERE id = $1", [req.userId]),
  ]);
  proxy(res, "/recommendations", {
    transactions,
    budgets: budgets.rows.map((b) => ({ category: b.category, monthly_limit: Number(b.monthly_limit) })),
    monthly_income: user.rows[0]?.monthly_income ? Number(user.rows[0].monthly_income) : null,
  });
});
