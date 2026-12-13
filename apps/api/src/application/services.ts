import { Store, Source, LibraryTx } from "./ports";
import {
  normalize,
  normalized,
  preventDuplicate,
  canRemove,
} from "../domain/library";
import {
  Change,
  Copy,
  Draft,
  Query,
  State,
} from "../../../../contracts/catalog";

export class Lookup {
  constructor(
    private store: Store,
    private source: Source,
  ) {}
  async find(uid: string, value: string) {
    const isbn = normalize(value);
    return (await this.store.byIsbn(uid, isbn)) ?? this.source.fetch(isbn);
  }
}
export async function register(tx: LibraryTx, uid: string, data: Draft) {
  const draft = normalized(data);
  preventDuplicate(draft, await tx.match(uid, draft));
  return tx.insert(uid, draft);
}
export class Books {
  constructor(private store: Store) {}
  create(uid: string, d: Draft) {
    return this.store.transaction(uid, (tx) => register(tx, uid, d));
  }
  revise(uid: string, id: string, c: Change) {
    return this.store.patch(uid, id, c);
  }
  mark(uid: string, id: string, s: State) {
    return this.store.status(uid, id, s);
  }
  search(uid: string, q: Query) {
    return this.store.select(uid, q);
  }
  one(uid: string, id: string) {
    return this.store.one(uid, id);
  }
  summary(uid: string) {
    return this.store.counts(uid);
  }
  remove(uid: string, id: string) {
    return this.store.transaction(uid, async (tx) => {
      canRemove(await tx.lock(uid, id));
      await tx.remove(uid, id);
    });
  }
}
export class Copies {
  constructor(private store: Store) {}
  attach(uid: string, id: string, c: Copy) {
    return this.store.transaction(uid, async (tx) => {
      await tx.lock(uid, id);
      return tx.append(uid, id, c);
    });
  }
  update(uid: string, id: string, c: Copy) {
    return this.store.alter(uid, id, c);
  }
  drop(uid: string, id: string) {
    return this.store.drop(uid, id);
  }
}
