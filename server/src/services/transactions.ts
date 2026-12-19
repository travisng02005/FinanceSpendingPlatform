import { db } from "../db/index.js";
import type { MlTransaction } from "./mlClient.js";
import { TRANSFER_CATEGORY } from "./bankCsv.js";

/** Shown as the account of transactions added by hand (stored as NULL). */
export const MANUAL_ACCOUNT = "Manual entry";

export interface Transaction extends MlTransaction {
  account: string;
}

export async function getUserTransactions(userId: number): Promise<Transaction[]> {
  const { rows } = await db().query(
    `SELECT id, occurred_on, merchant, description, amount, category, account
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
    account: r.account ?? MANUAL_ACCOUNT,
  }));
}

/**
 * Which slice of the data the dashboard is looking at. Every field is optional: a missing date bound is
 * open-ended, missing accounts means all accounts, and missing categories means the default view
 * (everything except Transfers). Present-but-empty lists match nothing.
 */
export interface Scope {
  from?: string;
  to?: string;
  accounts?: string[];
  categories?: string[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const list = (v: unknown): string[] | undefined =>
  v === undefined ? undefined : (Array.isArray(v) ? v : [v]).map(String).filter((s) => s !== "");

/** Reads ?from=YYYY-MM-DD&to=YYYY-MM-DD&account=A&account=B&category=C from a query string. */
export function parseScope(query: Record<string, unknown>): Scope {
  const date = (v: unknown) => (typeof v === "string" && ISO_DATE.test(v) ? v : undefined);
  return { from: date(query.from), to: date(query.to), accounts: list(query.account), categories: list(query.category) };
}

export interface ScopeOptions {
  /** Apply the from/to bounds. False for views that need the full history (the forecast). */
  dates?: boolean;
  /** When no category filter is given, keep Transfers too (listings) instead of leaving them out (analytics). */
  includeTransfers?: boolean;
}

export function applyScope<T extends Transaction>(txs: T[], scope: Scope, opts: ScopeOptions = {}): T[] {
  const { dates = true, includeTransfers = false } = opts;
  const accounts = scope.accounts && new Set(scope.accounts);
  const categories = scope.categories && new Set(scope.categories);
  return txs.filter((t) => {
    if (dates && scope.from && t.date < scope.from) return false;
    if (dates && scope.to && t.date > scope.to) return false;
    if (accounts && !accounts.has(t.account)) return false;
    const category = t.category ?? "Uncategorized";
    if (categories) return categories.has(category);
    return includeTransfers || category !== TRANSFER_CATEGORY;
  });
}

/** The user's transactions within a scope; see ScopeOptions. */
export async function getScopedTransactions(userId: number, scope: Scope, opts: ScopeOptions = {}) {
  return applyScope(await getUserTransactions(userId), scope, opts);
}

/** Totals for a scope, computed here so the headline numbers don't depend on the ML service. */
export function summarize(txs: Transaction[], scope: Scope) {
  const total = txs.reduce((s, t) => s + t.amount, 0);
  const byCategory = new Map<string, number>();
  for (const t of txs) byCategory.set(t.category ?? "Uncategorized", (byCategory.get(t.category ?? "Uncategorized") ?? 0) + t.amount);

  // Average over the selected period, or over the span of the data when the period is open-ended.
  const dates = txs.map((t) => t.date).sort();
  const start = scope.from ?? dates[0];
  const end = scope.to ?? dates.at(-1);
  const days = start && end ? (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1 : 0;
  const months = Math.max(days / 30.44, 1);

  return {
    total: Math.round(total * 100) / 100,
    count: txs.length,
    perMonth: Math.round((total / months) * 100) / 100,
    byCategory: [...byCategory]
      .map(([category, t]) => ({ category, total: Math.round(t * 100) / 100 }))
      .sort((a, b) => b.total - a.total),
  };
}
