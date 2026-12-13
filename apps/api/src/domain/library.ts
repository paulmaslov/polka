import type { Draft, Entry } from "../../../../contracts/catalog";
export class Problem extends Error {
  constructor(
    message: string,
    readonly status = 400,
    readonly entryId?: string,
  ) {
    super(message);
  }
}
export class Missing extends Problem {
  constructor() {
    super("Запись не найдена", 404);
  }
}
function check(prefix: string) {
  return (
    (10 -
      ([...prefix].reduce(
        (n, c, i) => n + Number(c) * (i % 2 === 0 ? 1 : 3),
        0,
      ) %
        10)) %
    10
  );
}
export function normalize(value: string) {
  const s = value.toUpperCase().replace(/[\s-]/g, "");
  if (
    /^\d{9}[\dX]$/.test(s) &&
    [...s].reduce((n, c, i) => n + (c === "X" ? 10 : Number(c)) * (10 - i), 0) %
      11 ===
      0
  ) {
    const part = "978" + s.slice(0, 9);
    return part + check(part);
  }
  if (/^97[89]\d{10}$/.test(s) && check(s.slice(0, 12)) === Number(s[12]))
    return s;
  throw new Problem("Проверьте ISBN и контрольную цифру", 422);
}
export function normalized(d: Draft): Draft {
  return {
    ...d,
    isbn: d.isbn ? normalize(d.isbn) : null,
    authors: [...new Set(d.authors)],
    genres: [...new Set(d.genres)],
  };
}
export function preventDuplicate(d: Draft, found?: Entry) {
  if (found && (d.isbn || !d.distinct))
    throw new Problem("Это издание уже есть в библиотеке", 409, found.id);
}
export function canRemove(count: number) {
  if (count) throw new Problem("Сначала удалите экземпляры книги", 409);
}
