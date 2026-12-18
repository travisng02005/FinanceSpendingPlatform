// What the user picked in the scope bar, and how it turns into the API's Scope.
import type { Facets, Scope } from "./api/client";

export type RangePreset = "30d" | "3m" | "12m" | "ytd" | "all" | "custom";

export const RANGE_LABELS: Record<RangePreset, string> = {
  "30d": "Last 30 days",
  "3m": "Last 3 months",
  "12m": "Last 12 months",
  ytd: "Year to date",
  all: "All time",
  custom: "Custom",
};

export interface ScopeSelection {
  range: RangePreset;
  customFrom: string; // YYYY-MM-DD, used when range is "custom"
  customTo: string;
  // Stored as exclusions so accounts and categories that appear later (a new import) are included by default.
  excludedAccounts: string[];
  excludedCategories: string[];
}

export const DEFAULT_SELECTION: ScopeSelection = {
  range: "all",
  customFrom: "",
  customTo: "",
  excludedAccounts: [],
  excludedCategories: ["Transfers"],
};

const STORAGE_KEY = "spendwise_scope";

export function loadSelection(): ScopeSelection {
  try {
    return { ...DEFAULT_SELECTION, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") };
  } catch {
    return DEFAULT_SELECTION;
  }
}

export const saveSelection = (s: ScopeSelection) => localStorage.setItem(STORAGE_KEY, JSON.stringify(s));

export const isDefaultSelection = (s: ScopeSelection) => JSON.stringify(s) === JSON.stringify(DEFAULT_SELECTION);

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const today = () => iso(new Date());

function rangeBounds(s: ScopeSelection): { from?: string; to?: string } {
  const now = new Date();
  const ago = (days: number, months = 0) => iso(new Date(now.getFullYear(), now.getMonth() - months, now.getDate() - days));
  switch (s.range) {
    case "30d": return { from: ago(29), to: iso(now) };
    case "3m": return { from: ago(0, 3), to: iso(now) };
    case "12m": return { from: ago(0, 12), to: iso(now) };
    case "ytd": return { from: `${now.getFullYear()}-01-01`, to: iso(now) };
    case "all": return {};
    case "custom": return { from: s.customFrom || undefined, to: s.customTo || undefined };
  }
}

/** The API scope for a selection. Categories are always sent explicitly so Transfers can be switched on. */
export function toScope(s: ScopeSelection, facets: Facets): Scope {
  const accounts = facets.accounts.filter((a) => !s.excludedAccounts.includes(a));
  return {
    ...rangeBounds(s),
    accounts: accounts.length === facets.accounts.length ? undefined : accounts,
    categories: facets.categories.filter((c) => !s.excludedCategories.includes(c)),
  };
}

const short = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export function rangeLabel(s: ScopeSelection): string {
  if (s.range !== "custom") return RANGE_LABELS[s.range];
  if (s.customFrom && s.customTo) return `${short(s.customFrom)} – ${short(s.customTo)}`;
  if (s.customFrom) return `Since ${short(s.customFrom)}`;
  if (s.customTo) return `Until ${short(s.customTo)}`;
  return RANGE_LABELS.all;
}
