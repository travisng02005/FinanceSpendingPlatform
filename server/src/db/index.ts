import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { newDb } from "pg-mem";
import { config } from "../config.js";
import { seedDemoData } from "./seed.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(here, "../../../db/schema.sql");

export type Queryable = Pick<pg.Pool, "query">;

let pool: Queryable;

/**
 * Connects to PostgreSQL when DATABASE_URL is set.
 * Otherwise spins up pg-mem (an in-memory Postgres emulator) and seeds a demo user,
 * so the app runs with zero setup. Data is lost on restart in that mode.
 */
export async function initDb(): Promise<void> {
  if (config.databaseUrl) {
    pool = new pg.Pool({ connectionString: config.databaseUrl });
    // Docker only runs schema.sql when the volume is first created; re-applying it (it is idempotent)
    // brings older databases up to date with columns added since.
    await pool.query(fs.readFileSync(schemaPath, "utf8"));
    console.log("[db] connected to PostgreSQL");
    return;
  }

  const mem = newDb();
  mem.public.none(fs.readFileSync(schemaPath, "utf8"));
  const { Pool } = mem.adapters.createPg();
  pool = new Pool();
  await seedDemoData(pool);
  console.log("[db] using in-memory pg-mem database with demo data (demo@example.com / demo1234)");
}

export function db(): Queryable {
  if (!pool) throw new Error("Database not initialised");
  return pool;
}
