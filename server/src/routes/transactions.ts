import express, { Router } from "express";
import { z } from "zod";
import { db } from "../db/index.js";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { callMl } from "../services/mlClient.js";
import { getScopedTransactions, getUserTransactions, parseScope, summarize } from "../services/transactions.js";
import { accountLabel, CsvFormatError, parseBankCsv, type ParsedRow } from "../services/bankCsv.js";

export const transactionsRouter = Router();
transactionsRouter.use(requireAuth);

// GET / and /summary accept the scope query (?from&to&account&category, see services/transactions.ts).
transactionsRouter.get("/", async (req: AuthedRequest, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 500);
  // Without a category filter a listing shows everything, Transfers included; analytics leave them out.
  const rows = await getScopedTransactions(req.userId!, parseScope(req.query), { includeTransfers: true });
  res.json(rows.slice(0, limit));
});

transactionsRouter.get("/summary", async (req: AuthedRequest, res) => {
  const scope = parseScope(req.query);
  res.json(summarize(await getScopedTransactions(req.userId!, scope), scope));
});

/** The values the scope filters can take, from all of the user's data. */
transactionsRouter.get("/facets", async (req: AuthedRequest, res) => {
  const all = await getUserTransactions(req.userId!);
  const distinct = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b));
  res.json({
    accounts: distinct(all.map((t) => t.account)),
    categories: distinct(all.map((t) => t.category ?? "Uncategorized")),
    firstDate: all.at(-1)?.date ?? null,
    lastDate: all[0]?.date ?? null,
  });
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

const dedupeKey = (date: string, merchant: string, amount: number) =>
  `${date}|${merchant.toLowerCase()}|${amount.toFixed(2)}`;

/** Fills in categories the bank didn't give us using the ML classifier; stops calling it after the first failure. */
async function categorizeMissing(rows: ParsedRow[]) {
  const results = new Map<ParsedRow, { category: string; confidence: number }>();
  const todo = rows.filter((r) => !r.category);
  for (let i = 0; i < todo.length; i += 10) {
    const batch = todo.slice(i, i + 10);
    try {
      const preds = await Promise.all(batch.map((r) =>
        callMl<{ category: string; confidence: number }>("/categorize", { merchant: r.merchant, description: r.description, amount: r.amount })
      ));
      batch.forEach((r, j) => results.set(r, preds[j]));
    } catch (err) {
      console.warn("[ml] categorize unavailable during import:", (err as Error).message);
      break;
    }
  }
  return results;
}

// Body is the raw CSV file (Content-Type: text/csv), as downloaded from Chase or Capital One.
// ?filename= (the uploaded file's name) lets the account label include the account's last four digits.
transactionsRouter.post("/import", express.text({ type: ["text/csv", "text/plain"], limit: "5mb" }), async (req: AuthedRequest, res) => {
  if (typeof req.body !== "string" || !req.body.trim()) {
    return res.status(400).json({ error: "Send the CSV file as the request body with Content-Type: text/csv." });
  }

  let parsed;
  try {
    parsed = parseBankCsv(req.body);
  } catch (err) {
    if (err instanceof CsvFormatError) return res.status(400).json({ error: err.message });
    throw err;
  }

  // Skip rows already in the account. Counting keys (instead of a set) keeps two identical
  // purchases on the same day when the file has both, while re-uploading the file adds nothing.
  const existing = new Map<string, number>();
  for (const t of await getUserTransactions(req.userId!)) {
    const k = dedupeKey(t.date, t.merchant, t.amount);
    existing.set(k, (existing.get(k) ?? 0) + 1);
  }
  const fresh = parsed.rows.filter((r) => {
    const k = dedupeKey(r.date, r.merchant, r.amount);
    const left = existing.get(k) ?? 0;
    if (left > 0) { existing.set(k, left - 1); return false; }
    return true;
  });

  const predictions = await categorizeMissing(fresh);
  const account = accountLabel(parsed.format, typeof req.query.filename === "string" ? req.query.filename : "");

  const COLUMNS = 9;
  for (let i = 0; i < fresh.length; i += 200) {
    const chunk = fresh.slice(i, i + 200);
    const params: unknown[] = [];
    const values = chunk.map((r) => {
      const p = predictions.get(r);
      params.push(req.userId, r.date, r.merchant, r.description, r.amount, r.category ?? p?.category ?? "Uncategorized", p?.category ?? null, p?.confidence ?? null, account);
      const placeholders = Array.from({ length: COLUMNS }, (_, k) => `$${params.length - COLUMNS + 1 + k}`);
      return `(${placeholders.join(", ")})`;
    });
    await db().query(
      `INSERT INTO transactions (user_id, occurred_on, merchant, description, amount, category, predicted_category, category_confidence, account)
       VALUES ${values.join(", ")}`,
      params
    );
  }

  res.status(201).json({
    format: parsed.format,
    account,
    imported: fresh.length,
    duplicates: parsed.rows.length - fresh.length,
    skipped: parsed.skipped,
    uncategorized: fresh.filter((r) => !r.category && !predictions.has(r)).length,
  });
});
