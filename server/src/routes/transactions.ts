import { Router } from "express";
import { z } from "zod";
import { db } from "../db/index.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { callMl } from "../services/mlClient.js";
import { getUserTransactions } from "../services/transactions.js";

export const transactionsRouter = Router();
transactionsRouter.use(requireAuth);

transactionsRouter.get("/", async (req: AuthedRequest, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 500);
  const all = await getUserTransactions(req.userId!);
  res.json(all.slice(0, limit));
});

const createSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  merchant: z.string().min(1),
  description: z.string().optional(),
  amount: z.number().positive(),
  category: z.string().optional(), // omit to let the ML classifier decide
});

transactionsRouter.post("/", async (req: AuthedRequest, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const t = parsed.data;

  let predicted: { category: string; confidence: number } | null = null;
  try {
    predicted = await callMl("/categorize", { merchant: t.merchant, description: t.description ?? "", amount: t.amount });
  } catch (err) {
    console.warn("[ml] categorize unavailable:", (err as Error).message);
  }

  const { rows } = await db().query(
    `INSERT INTO transactions (user_id, occurred_on, merchant, description, amount, category, predicted_category, category_confidence)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [
      req.userId, t.date, t.merchant, t.description ?? null, t.amount,
      t.category ?? predicted?.category ?? "Uncategorized",
      predicted?.category ?? null, predicted?.confidence ?? null,
    ]
  );
  res.status(201).json(rows[0]);
});

transactionsRouter.delete("/:id", async (req: AuthedRequest, res) => {
  await db().query("DELETE FROM transactions WHERE id = $1 AND user_id = $2", [Number(req.params.id), req.userId]);
  res.status(204).end();
});
