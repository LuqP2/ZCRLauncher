import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
export { sql, type SQL } from "drizzle-orm";

export const dbConfigured = Boolean(process.env.DATABASE_URL);

function connect() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing.");
  return drizzle(postgres(process.env.DATABASE_URL, { max: 5, prepare: false }));
}

const state = globalThis as typeof globalThis & { zaccariaDb?: ReturnType<typeof connect> };

export function db() {
  return state.zaccariaDb ??= connect();
}
