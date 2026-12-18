import { db } from "../db/index.js";
import type { MlTransaction } from "./mlClient.js";
import { TRANSFER_CATEGORY } from "./bankCsv.js";

export async function getUserTransactions(userId: number): Promise<MlTransaction[]> {
  const { rows } = await db().query(
    `SELECT id, occurred_on, merchant, description, amount, category
     FROM transactions WHERE user_id = $1 ORDER BY occurred_on DESC, id DESC`,
    [userId]
  );
  return rows.map((r) => ({
    id: r.id,
    date: r.occurred_on instanceof Date ? r.occurred_on.toISOString().slice(0, 10) : String(r.occurred_on).slice(0, 10),
    merchant: r.merchant,
    description: r.description,
    amount: Number(r.amount),
    category: r.category,
  }));
}

/** Transactions that count as spending for analytics: everything except money sent to people. */
export async function getSpendingTransactions(userId: number): Promise<MlTransaction[]> {
  return (await getUserTransactions(userId)).filter((t) => t.category !== TRANSFER_CATEGORY);
}
