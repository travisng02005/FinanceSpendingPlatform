import { Router } from "express";
import { z } from "zod";
import { db } from "../db/index.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";

export const budgetsRouter = Router();
budgetsRouter.use(requireAuth);

budgetsRouter.get("/", async (req: AuthedRequest, res) => {
  const { rows } = await db().query("SELECT category, monthly_limit FROM budgets WHERE user_id = $1 ORDER BY category", [
    req.userId,
  ]);
  res.json(rows.map((r) => ({ category: r.category, monthlyLimit: Number(r.monthly_limit) })));
});

const upsertSchema = z.object({ category: z.string().min(1), monthlyLimit: z.number().nonnegative() });

budgetsRouter.put("/", async (req: AuthedRequest, res) => {
  const parsed = upsertSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { category, monthlyLimit } = parsed.data;
  await db().query("DELETE FROM budgets WHERE user_id = $1 AND category = $2", [req.userId, category]);
  await db().query("INSERT INTO budgets (user_id, category, monthly_limit) VALUES ($1, $2, $3)", [
    req.userId, category, monthlyLimit,
  ]);
  res.json({ category, monthlyLimit });
});
