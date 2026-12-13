import { Kysely, PostgresDialect, Generated, Transaction, sql } from "kysely";
import { Pool } from "pg";
import type {
  Change,
  Copy,
  Draft,
  Entry,
  Item,
  Query,
  Report,
  State,
  Status,
  Summary,
} from "../../../../contracts/catalog";
import { Accounts, Store, LibraryTx } from "../application/ports";
import { Missing, Problem } from "../domain/library";

interface DB {
  users: {
    id: Generated<string>;
    email: string | null;
    password_hash: string | null;
  };
  authors: { id: Generated<string>; full_name: string };
  books: {
    id: Generated<string>;
    isbn13: string | null;
    title: string;
    publisher: string | null;
    year: number | null;
    cover: string | null;
    genres: string[];
  };
  book_authors: { book_id: string; author_id: string; position: number };
  user_books: {
    id: Generated<string>;
    user_id: string;
    book_id: string;
    status: Status;
    date_read?: string | null;
    changes: Generated<string>;
  };
  book_copies: {
    id: Generated<string>;
    user_id: string;
    user_book_id: string;
    condition: Copy["condition"];
    storage_location: string;
    inventory_code: string | null;
    note: string | null;
  };
  import_jobs: {
    id: Generated<string>;
    user_id: string;
    accepted: number;
    skipped: number;
    errors: string;
  };
  catalog_entries: Entry & { user_id: string; created_at: Date };
}
export function connect() {
  if (!process.env.DATABASE_URL) throw Error("Заполните DATABASE_URL");
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
  });
  return new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });
}
type Db = Kysely<DB>;
const cards = (db: Db, uid: string) =>
  db
    .selectFrom("catalog_entries")
    .where("user_id", "=", uid)
    .select([
      "id",
      "bookId",
      "isbn",
      "title",
      "authors",
      "genres",
      "publisher",
      "cover",
      "year",
      "status",
      "dateRead",
      "copies",
    ]);
const get = (db: Db, uid: string, id: string) =>
  cards(db, uid)
    .where("id", "=", id)
    .executeTakeFirstOrThrow(() => new Missing());
const copyValues = (c: Copy) => ({
  condition: c.condition,
  storage_location: c.location,
  inventory_code: c.inventory || null,
  note: c.note || null,
});
const returned = [
  "id as copyId",
  "condition",
  "storage_location as location",
  "inventory_code as inventory",
  "note",
] as const;
const batchSize = 24;

export class PgAccounts implements Accounts {
  constructor(private db: Db) {}
  signup(email: string | null, hash: string | null) {
    return this.db
      .insertInto("users")
      .values({ email, password_hash: hash })
      .returning(["id", "email"])
      .executeTakeFirstOrThrow();
  }
  byEmail(email: string) {
    return this.db
      .selectFrom("users")
      .selectAll()
      .where("email", "=", email)
      .executeTakeFirst();
  }
  current(id: string) {
    return this.db
      .selectFrom("users")
      .select(["id", "email"])
      .where("id", "=", id)
      .executeTakeFirst();
  }
}

class CatalogTx implements LibraryTx {
  constructor(private db: Transaction<DB>) {}
  async setDate(uid: string, id: string, date: string) {
    await this.db
      .updateTable("user_books")
      .set({ date_read: date })
      .where("id", "=", id)
      .where("user_id", "=", uid)
      .execute();
  }
  async match(uid: string, d: Draft) {
    const q = cards(this.db, uid);
    if (d.isbn) return q.where("isbn", "=", d.isbn).executeTakeFirst();
    const key = (s: string) => s.toLowerCase().trim().replace(/\s+/g, " ");
    const rows = await q
      .where(
        sql<boolean>`lower(regexp_replace(title,'[[:space:]]+',' ','g'))=${key(d.title)}`,
      )
      .execute();
    return rows.find(
      (r) => key(r.authors.join(" ")) === key(d.authors.join(" ")),
    );
  }
  async insert(uid: string, d: Draft) {
    const { isbn, title, authors, publisher, year, cover, genres, status } = d;
    const created = await this.db
      .insertInto("books")
      .values({
        isbn13: isbn || null,
        title,
        publisher: publisher ?? null,
        year: year ?? null,
        cover: cover ?? null,
        genres,
      })
      .onConflict((c) => c.column("isbn13").doNothing())
      .returning("id")
      .executeTakeFirst();
    const book =
      created ??
      (await this.db
        .selectFrom("books")
        .where("isbn13", "=", isbn!)
        .select("id")
        .executeTakeFirstOrThrow());
    if (created) {
      for (const [position, full_name] of authors.entries()) {
        const author = await this.db
          .insertInto("authors")
          .values({ full_name })
          .returning("id")
          .executeTakeFirstOrThrow();
        await this.db
          .insertInto("book_authors")
          .values({ position, book_id: book.id, author_id: author.id })
          .execute();
      }
    }
    const changes = created
      ? {}
      : { title, authors, publisher, year, cover, genres };
    const { id } = await this.db
      .insertInto("user_books")
      .values({
        user_id: uid,
        book_id: book.id,
        status,
        changes: JSON.stringify(changes),
      })
      .returning("id")
      .executeTakeFirstOrThrow();
    return get(this.db, uid, id);
  }
  async lock(uid: string, id: string) {
    await this.db
      .selectFrom("user_books")
      .select("id")
      .where("user_id", "=", uid)
      .where("id", "=", id)
      .forUpdate()
      .executeTakeFirstOrThrow(() => new Missing());
    const n = await this.db
      .selectFrom("book_copies")
      .select(sql<number>`count(*)::int`.as("n"))
      .where("user_book_id", "=", id)
      .executeTakeFirstOrThrow();
    return n.n;
  }
  append(uid: string, id: string, c: Copy): Promise<Item> {
    return this.db
      .insertInto("book_copies")
      .values({ user_book_id: id, user_id: uid, ...copyValues(c) })
      .returning(returned)
      .executeTakeFirstOrThrow();
  }
  async remove(uid: string, id: string) {
    await this.db
      .deleteFrom("user_books")
      .where("user_id", "=", uid)
      .where("id", "=", id)
      .execute();
  }
}
export class PgStore implements Store {
  constructor(private db: Db) {}
  transaction<T>(uid: string, run: (tx: LibraryTx) => Promise<T>) {
    return this.db.transaction().execute(async (t) => {
      // Serialise check-and-create for the same owner, including editions without ISBN.
      await sql`select pg_advisory_xact_lock(hashtextextended(${uid},0))`.execute(
        t,
      );
      return run(new CatalogTx(t));
    });
  }
  one(uid: string, id: string) {
    return get(this.db, uid, id);
  }
  async byIsbn(uid: string, isbn: string) {
    const match = await cards(this.db, uid)
      .where("isbn", "=", isbn)
      .executeTakeFirst();
    if (!match) return;
    const { title, authors, publisher, year, genres, cover } = match;
    return { title, authors, publisher, year, genres, cover, isbn };
  }
  private filter(uid: string, q: Query) {
    let s = cards(this.db, uid);
    if (q.text)
      s = s.where(
        sql<boolean>`strpos(lower(concat_ws(' ',title,array_to_string(authors,' '),isbn)),lower(${q.text}))>0`,
      );
    if (q.status) s = s.where("status", "=", q.status);
    if (q.genre) s = s.where(sql<boolean>`${q.genre}=ANY(genres)`);
    if (q.location || q.condition) {
      const f = JSON.stringify([
        { location: q.location, condition: q.condition },
      ]);
      s = s.where(sql<boolean>`copies @> ${f}::jsonb`);
    }
    if (q.order === "title")
      s = s.orderBy(sql`lower(title) collate "ru-x-icu"`);
    else if (q.order === "author")
      s = s.orderBy(sql`lower(authors[1]) collate "ru-x-icu"`);
    else if (q.order === "year") s = s.orderBy(sql`year desc nulls last`);
    else s = s.orderBy("created_at", "desc");
    return s.orderBy("id");
  }
  async select(uid: string, q: Query) {
    const filtered = this.filter(uid, q);
    const [items, count] = await Promise.all([
      filtered
        .limit(batchSize)
        .offset((q.page - 1) * batchSize)
        .execute(),
      filtered
        .clearSelect()
        .clearOrderBy()
        .select(sql<number>`count(*)::int`.as("total"))
        .executeTakeFirstOrThrow(),
    ]);
    return { items, total: count.total, pageSize: batchSize };
  }
  rows(uid: string, q: Query) {
    return this.filter(uid, q).execute();
  }
  async counts(uid: string): Promise<Summary> {
    const { rows } = await sql<Summary>`
   select count(*) filter(where status='READING')::int as "READING",
     count(*) filter(where status='READ')::int as "READ",
     count(*) filter(where status='WANT')::int as "WANT",
     count(*)::int as total,
     (select count(*)::int from book_copies where user_id=${uid}) as copies,
     array(select distinct storage_location from book_copies where user_id=${uid} order by 1) as locations,
     array(select distinct unnest(genres) from catalog_entries where user_id=${uid} order by 1) as genres
    from user_books where user_id=${uid}`.execute(this.db);
    return rows[0];
  }
  async patch(uid: string, id: string, c: Change) {
    await this.db
      .updateTable("user_books")
      .set({ changes: sql<string>`changes || ${JSON.stringify(c)}::jsonb` })
      .where("id", "=", id)
      .where("user_id", "=", uid)
      .execute();
    return this.one(uid, id);
  }
  async status(uid: string, id: string, s: State) {
    await this.db
      .updateTable("user_books")
      .set({ status: s.status, date_read: s.dateRead ?? null })
      .where("id", "=", id)
      .where("user_id", "=", uid)
      .execute();
    return this.one(uid, id);
  }
  alter(uid: string, copyId: string, c: Copy) {
    return this.db
      .updateTable("book_copies")
      .set(copyValues(c))
      .where("user_id", "=", uid)
      .where("id", "=", copyId)
      .returning(returned)
      .executeTakeFirstOrThrow(() => new Missing());
  }
  async drop(uid: string, copyId: string) {
    const result = await this.db
      .deleteFrom("book_copies")
      .where("id", "=", copyId)
      .where("user_id", "=", uid)
      .executeTakeFirst();
    if (!result.numDeletedRows) throw new Missing();
  }
  async log(uid: string, r: Report) {
    const row = await this.db
      .insertInto("import_jobs")
      .values({
        user_id: uid,
        accepted: r.accepted,
        skipped: r.skipped,
        errors: JSON.stringify(r.errors),
      })
      .returning("id")
      .executeTakeFirstOrThrow();
    return row.id;
  }
  onModuleDestroy() {
    return this.db.destroy();
  }
}
