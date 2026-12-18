import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "../db/index.js";
import { requireAuth, signToken, type AuthedRequest } from "../middleware/auth.js";

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  password: z.string().min(8),
  monthlyIncome: z.number().positive().optional(),
});

authRouter.post("/register", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const { email, name, password, monthlyIncome } = parsed.data;

  const existing = await db().query("SELECT id FROM users WHERE email = $1", [email.toLowerCase()]);
  if (existing.rows.length) return res.status(409).json({ error: "Email already registered" });

  const hash = await bcrypt.hash(password, 10);
  const { rows } = await db().query(
    "INSERT INTO users (email, name, password_hash, monthly_income) VALUES ($1, $2, $3, $4) RETURNING id, email, name",
    [email.toLowerCase(), name, hash, monthlyIncome ?? null]
  );
  res.status(201).json({ token: signToken(rows[0].id), user: rows[0] });
});

authRouter.post("/login", async (req, res) => {
  const { email, password } = req.body ?? {};
  const { rows } = await db().query("SELECT id, email, name, password_hash FROM users WHERE email = $1", [
    String(email ?? "").toLowerCase(),
  ]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(String(password ?? ""), user.password_hash))) {
    return res.status(401).json({ error: "Invalid email or password" });
  }
  res.json({ token: signToken(user.id), user: { id: user.id, email: user.email, name: user.name } });
});

authRouter.get("/me", requireAuth, async (req: AuthedRequest, res) => {
  const { rows } = await db().query("SELECT id, email, name, monthly_income FROM users WHERE id = $1", [req.userId]);
  if (!rows[0]) return res.status(404).json({ error: "User not found" });
  res.json({ ...rows[0], monthly_income: rows[0].monthly_income ? Number(rows[0].monthly_income) : null });
});
