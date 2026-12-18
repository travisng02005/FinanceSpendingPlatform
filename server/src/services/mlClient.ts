import { config } from "../config.js";

/** Thin HTTP client for the Python ML service (ml/). */
export async function callMl<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${config.mlServiceUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`ML service ${path} failed: ${res.status}`);
  return (await res.json()) as T;
}

export interface MlTransaction {
  id: number;
  date: string;
  merchant: string;
  description: string | null;
  amount: number;
  category: string | null;
}
