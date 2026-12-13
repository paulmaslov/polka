import type {
  Change,
  Copy,
  Draft,
  Entry,
  Item,
  Metadata,
  Page,
  Query,
  Report,
  State,
  Summary,
  User,
} from "../../../../contracts/catalog";

export abstract class Source {
  abstract fetch(isbn: string): Promise<Metadata>;
}
export interface LibraryTx {
  setDate(uid: string, id: string, date: string): Promise<void>;
  match(uid: string, draft: Draft): Promise<Entry | undefined>;
  insert(uid: string, draft: Draft): Promise<Entry>;
  lock(uid: string, id: string): Promise<number>;
  append(uid: string, id: string, data: Copy): Promise<Item>;
  remove(uid: string, id: string): Promise<void>;
}
export abstract class Store {
  abstract transaction<T>(
    uid: string,
    run: (tx: LibraryTx) => Promise<T>,
  ): Promise<T>;
  abstract byIsbn(uid: string, isbn: string): Promise<Metadata | undefined>;
  abstract select(uid: string, query: Query): Promise<Page>;
  abstract rows(uid: string, query: Query): Promise<Entry[]>;
  abstract one(uid: string, id: string): Promise<Entry>;
  abstract counts(uid: string): Promise<Summary>;
  abstract patch(uid: string, id: string, change: Change): Promise<Entry>;
  abstract status(uid: string, id: string, state: State): Promise<Entry>;
  abstract alter(uid: string, copyId: string, copy: Copy): Promise<Item>;
  abstract drop(uid: string, copyId: string): Promise<void>;
  abstract log(uid: string, report: Report): Promise<string>;
}
export abstract class Accounts {
  abstract signup(email: string | null, hash: string | null): Promise<User>;
  abstract byEmail(
    email: string,
  ): Promise<(User & { password_hash: string | null }) | undefined>;
  abstract current(id: string): Promise<User | undefined>;
}
