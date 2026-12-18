// Typed wrapper around the Express REST API. Requests go to /api, which Vite proxies to :4000 in dev.

export interface User { id: number; email: string; name: string; monthly_income?: number | null }
export interface Transaction { id: number; date: string; merchant: string; description: string | null; amount: number; category: string | null }
export interface Budget { category: string; monthlyLimit: number }
export interface MonthTotal { month: string; total: number }
export interface Patterns {
  monthly: MonthTotal[];
  by_category: { category: string; total: number }[];
  by_weekday: { weekday: string; total: number; count: number }[];
  recurring: { merchant: string; typical_amount: number; months_seen: number }[];
  trends: { category: string; pct_change_per_month: number }[];
}
export interface Forecast {
  model: string;
  history: MonthTotal[];
  forecast: { month: string; predicted: number; lower: number; upper: number }[];
}
export interface Anomaly { id: number; date: string; merchant: string; category: string; amount: number; typical_amount: number; score: number; reason: string }
export interface ImportResult {
  format: "chase-card" | "chase-checking" | "capitalone-card" | "capitalone-checking";
  imported: number;
  duplicates: number;
  skipped: { reason: string; count: number }[];
  uncategorized: number;
}
export interface Recommendation { severity: "high" | "medium" | "low"; title: string; detail: string }

const TOKEN_KEY = "spendwise_token";
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = tokenStore.get();
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, typeof body.error === "string" ? body.error : `Request failed (${res.status})`);
  return body as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (name: string, email: string, password: string) =>
    request<{ token: string; user: User }>("/auth/register", { method: "POST", body: JSON.stringify({ name, email, password }) }),
  me: () => request<User>("/auth/me"),

  transactions: (limit = 50) => request<Transaction[]>(`/transactions?limit=${limit}`),
  addTransaction: (t: { date: string; merchant: string; amount: number; category?: string }) =>
    request<Transaction>("/transactions", { method: "POST", body: JSON.stringify(t) }),
  deleteTransaction: (id: number) => request<void>(`/transactions/${id}`, { method: "DELETE" }),
  importCsv: (csv: string) =>
    request<ImportResult>("/transactions/import", { method: "POST", body: csv, headers: { "Content-Type": "text/csv" } }),

  budgets: () => request<Budget[]>("/budgets"),
  saveBudget: (b: Budget) => request<Budget>("/budgets", { method: "PUT", body: JSON.stringify(b) }),

  patterns: () => request<Patterns>("/insights/patterns"),
  forecast: (months = 3) => request<Forecast>(`/insights/forecast?months=${months}`),
  anomalies: () => request<{ anomalies: Anomaly[] }>("/insights/anomalies"),
  recommendations: () => request<{ recommendations: Recommendation[] }>("/insights/recommendations"),
};
