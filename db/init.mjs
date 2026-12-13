import pg from "pg";
import { readFile } from "node:fs/promises";
if (!process.env.DATABASE_URL) throw Error("Заполните DATABASE_URL");
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query("begin");
  await db.query("select pg_advisory_xact_lock(17432864)");
  await db.query(
    "create table if not exists polka_migrations (version integer primary key)",
  );
  const { rowCount } = await db.query(
    "select version from polka_migrations where version=1",
  );
  if (!rowCount) {
    await db.query(
      await readFile(new URL("./001_catalog.sql", import.meta.url), "utf8"),
    );
    await db.query("insert into polka_migrations values (1)");
  }
  if (
    !(await db.query("select 1 from polka_migrations where version=2")).rowCount
  ) {
    await db.query(
      await readFile(new URL("./002_cards.sql", import.meta.url), "utf8"),
    );
    await db.query("insert into polka_migrations values (2)");
  }
  await db.query("commit");
  console.log("Схема каталога готова");
} finally {
  await db.end();
}
