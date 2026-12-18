import bcrypt from "bcryptjs";
import type { Queryable } from "./index.js";

// Deterministic pseudo-random generator so the demo looks the same every run.
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const MERCHANTS: Record<string, { names: string[]; perMonth: number; min: number; max: number }> = {
  Groceries: { names: ["Whole Foods", "Trader Joe's", "Safeway"], perMonth: 6, min: 25, max: 140 },
  Dining: { names: ["Chipotle", "Starbucks", "Sushi Palace", "Local Pizza Co"], perMonth: 9, min: 6, max: 70 },
  Transport: { names: ["Uber", "Shell Gas", "Metro Card"], perMonth: 5, min: 10, max: 60 },
  Entertainment: { names: ["AMC Theatres", "Steam", "Ticketmaster"], perMonth: 2, min: 12, max: 90 },
  Shopping: { names: ["Amazon", "Target", "Uniqlo"], perMonth: 3, min: 15, max: 160 },
  Health: { names: ["CVS Pharmacy", "City Gym"], perMonth: 1, min: 20, max: 80 },
};

const FIXED = [
  { merchant: "Parkview Apartments", category: "Housing", amount: 1650, day: 1 },
  { merchant: "PG&E", category: "Utilities", amount: 95, day: 12 },
  { merchant: "Comcast Internet", category: "Utilities", amount: 70, day: 15 },
  { merchant: "Netflix", category: "Subscriptions", amount: 15.49, day: 8 },
  { merchant: "Spotify", category: "Subscriptions", amount: 11.99, day: 20 },
];

export async function seedDemoData(pool: Queryable) {
  const hash = await bcrypt.hash("demo1234", 10);
  const { rows } = await pool.query(
    "INSERT INTO users (email, name, password_hash, monthly_income) VALUES ($1, $2, $3, $4) RETURNING id",
    ["demo@example.com", "Demo User", hash, 5200]
  );
  const userId = rows[0].id as number;
  const rand = rng(42);
  const today = new Date();

  const insert = (date: Date, merchant: string, amount: number, category: string, anomaly = false) =>
    pool.query(
      `INSERT INTO transactions (user_id, occurred_on, merchant, amount, category, predicted_category, category_confidence, is_anomaly)
       VALUES ($1, $2, $3, $4, $5, $5, $6, $7)`,
      [userId, date.toISOString().slice(0, 10), merchant, amount.toFixed(2), category, (0.7 + rand() * 0.29).toFixed(3), anomaly]
    );

  // 9 months of history, ending today. Spending drifts upward slightly to make the forecast interesting.
  for (let m = 8; m >= 0; m--) {
    const monthStart = new Date(today.getFullYear(), today.getMonth() - m, 1);
    const daysInMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate();
    const lastDay = m === 0 ? today.getDate() : daysInMonth;
    const drift = 1 + (8 - m) * 0.025;

    for (const f of FIXED) {
      if (f.day <= lastDay) await insert(new Date(monthStart.getFullYear(), monthStart.getMonth(), f.day), f.merchant, f.amount, f.category);
    }
    for (const [category, spec] of Object.entries(MERCHANTS)) {
      const count = Math.round((spec.perMonth * lastDay) / daysInMonth);
      for (let i = 0; i < count; i++) {
        const day = 1 + Math.floor(rand() * lastDay);
        const merchant = spec.names[Math.floor(rand() * spec.names.length)];
        const amount = (spec.min + rand() * (spec.max - spec.min)) * drift;
        await insert(new Date(monthStart.getFullYear(), monthStart.getMonth(), day), merchant, amount, category);
      }
    }
  }

  // A couple of deliberately unusual transactions for the anomaly detector to find.
  const recent = (daysAgo: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo);
  await insert(recent(3), "Best Buy", 1299.99, "Shopping");
  await insert(recent(9), "Sushi Palace", 412.5, "Dining");

  const budgets: [string, number][] = [
    ["Groceries", 550], ["Dining", 350], ["Transport", 220], ["Entertainment", 120],
    ["Shopping", 300], ["Utilities", 180], ["Subscriptions", 40], ["Health", 80],
  ];
  for (const [category, limit] of budgets) {
    await pool.query("INSERT INTO budgets (user_id, category, monthly_limit) VALUES ($1, $2, $3)", [userId, category, limit]);
  }
}
