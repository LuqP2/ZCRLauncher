import { readFile, readdir } from "node:fs/promises";
import postgres from "postgres";

if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL in .env.local.");
const db = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
try {
  await db.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(444930)`;
    await tx`create table if not exists schema_migrations (filename text primary key)`;
    const applied = new Set((await tx`select filename from schema_migrations`).map((row) => row.filename));
    const directory = new URL("../db/", import.meta.url);
    for (const filename of (await readdir(directory)).filter((name) => name.endsWith(".sql")).sort()) {
      if (applied.has(filename)) continue;
      await tx.unsafe(await readFile(new URL(filename, directory), "utf8"));
      await tx`insert into schema_migrations values (${filename})`;
      console.log(`Applied ${filename}`);
    }
  });
} finally {
  await db.end();
}
