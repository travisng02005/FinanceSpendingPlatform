// Typed wrapper around the Express REST API. Requests go to /api, which Vite proxies to :4000 in dev.

export interface User { id: number; email: string; name: string; monthly_income?: number | null }
export interface Transaction { id: number; date: string; merchant: string; description: string | null; amount: number; category: string | null; account: string }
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
  account: string;
  imported: number;
  duplicates: number;
  skipped: { reason: string; count: number }[];
  uncategorized: number;
}
export interface Recommendation { severity: "high" | "medium" | "low"; title: string; detail: string }

/** The slice of data the dashboard shows. Omitted fields mean "no limit"; see server/src/services/transactions.ts. */
export interface Scope { from?: string; to?: string; accounts?: string[]; categories?: string[] }
export interface Facets { accounts: string[]; categories: string[]; firstDate: string | null; lastDate: string | null }
export interface Summary { total: number; count: number; perMonth: number; byCategory: { category: string; total: number }[] }

function scopeQuery(scope: Scope = {}, extra: Record<string, string | number> = {}): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(extra)) q.set(k, String(v));
  if (scope.from) q.set("from", scope.from);
  if (scope.to) q.set("to", scope.to);
  scope.accounts?.forEach((a) => q.append("account", a));
  if (scope.categories) {
    // An empty selection still has to reach the server as "match nothing", not "no filter".
    if (scope.categories.length === 0) q.set("category", "");
    scope.categories.forEach((c) => q.append("category", c));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}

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

  transactions: (scope?: Scope, limit = 50) => request<Transaction[]>(`/transactions${scopeQuery(scope, { limit })}`),
  summary: (scope?: Scope) => request<Summary>(`/transactions/summary${scopeQuery(scope)}`),
  facets: () => request<Facets>("/transactions/facets"),
  addTransaction: (t: { date: string; merchant: string; amount: number; category?: string }) =>
    request<Transaction>("/transactions", { method: "POST", body: JSON.stringify(t) }),
  deleteTransaction: (id: number) => request<void>(`/transactions/${id}`, { method: "DELETE" }),
  importCsv: (csv: string, filename: string) =>
    request<ImportResult>(`/transactions/import?filename=${encodeURIComponent(filename)}`, {
      method: "POST", body: csv, headers: { "Content-Type": "text/csv" },
    }),

  budgets: () => request<Budget[]>("/budgets"),
  saveBudget: (b: Budget) => request<Budget>("/budgets", { method: "PUT", body: JSON.stringify(b) }),

  patterns: (scope?: Scope) => request<Patterns>(`/insights/patterns${scopeQuery(scope)}`),
  // The server ignores the date range for forecasts; accounts and categories still apply.
  forecast: (scope?: Scope, months = 3) => request<Forecast>(`/insights/forecast${scopeQuery(scope, { months })}`),
  anomalies: (scope?: Scope) => request<{ anomalies: Anomaly[] }>(`/insights/anomalies${scopeQuery(scope)}`),
  recommendations: (scope?: Scope) => request<{ recommendations: Recommendation[] }>(`/insights/recommendations${scopeQuery(scope)}`),
};
