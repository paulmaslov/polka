import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import { z } from "zod";
import { Store } from "./ports";
import { register } from "./services";
import { Problem } from "../domain/library";
import {
  draft,
  state,
  copy,
  Query,
  Report,
  Copy,
  Draft,
} from "../../../../contracts/catalog";

const cols = [
  "entry_id",
  "title",
  "authors",
  "isbn13",
  "publisher",
  "year",
  "genres",
  "cover",
  "reading_status",
  "date_read",
  "copy_id",
  "inventory_code",
  "condition",
  "storage_location",
  "note",
];
const protect = (s: string) => (/^[=+\-@'\t\r]/.test(s) ? "'" + s : s);
const unprotect = (s: string) => (/^'[=+\-@'\t\r]/.test(s) ? s.slice(1) : s);
const array = (s: string) => {
  try {
    return JSON.parse(s || "[]");
  } catch {
    throw new Problem("Ожидается массив в формате JSON");
  }
};
type Group = {
  id: string;
  data: Draft;
  date: string | null;
  copies: Map<string, Copy>;
  lines: number[];
};

export class Exchange {
  constructor(private store: Store) {}
  async export(uid: string, q: Query) {
    const entries = await this.store.rows(uid, q);
    const rows = entries.flatMap((e) =>
      (e.copies.length ? e.copies : [null]).map((c) =>
        [
          e.id,
          e.title,
          JSON.stringify(e.authors),
          e.isbn,
          e.publisher,
          e.year,
          JSON.stringify(e.genres),
          e.cover,
          e.status,
          e.dateRead,
          c?.copyId,
          c?.inventory,
          c?.condition,
          c?.location,
          c?.note,
        ].map((v) => protect(String(v ?? ""))),
      ),
    );
    return stringify([cols, ...rows], {
      record_delimiter: "windows",
      bom: true,
    });
  }
  async load(uid: string, file: string) {
    let rows: string[][];
    try {
      rows = parse(file, {
        bom: true,
        skip_empty_lines: false,
        relax_column_count: true,
        max_record_size: 32768,
      });
    } catch {
      throw new Problem(
        "Не удалось прочитать CSV. Проверьте разделители и кавычки.",
      );
    }
    if (
      !rows.length ||
      rows[0].join(",") !== cols.join(",") ||
      rows[0].length !== cols.length
    )
      throw new Problem(
        "Заголовок не соответствует формату «Полки». Возьмите за образец выгрузку каталога.",
      );
    if (rows.length > 5001)
      throw new Problem("Допустимо до 5000 строк за одну загрузку");
    const result: Report = { accepted: 0, skipped: 0, errors: [] };
    const groups = new Map<string, Group>();
    function reject(line: number, field: string, reason: string) {
      result.skipped++;
      result.errors.push({ line, field, reason });
    }
    for (const [i, row] of rows.entries()) {
      if (!i) continue;
      const line = i + 1;
      let field = "entry_id";
      try {
        if (row.length !== cols.length)
          throw new Problem("Неверное количество столбцов");
        const [
          id,
          title,
          authors,
          isbn,
          publisher,
          year,
          genres,
          cover,
          status,
          date,
          idCopy,
          inventory,
          condition,
          location,
          note,
        ] = row.map(unprotect);
        z.uuid().parse(id);
        field = "reading_status";
        state.parse({ status, dateRead: date || null });
        field = "title";
        const data = draft.parse({
          title,
          authors: array(authors),
          isbn: isbn || null,
          publisher: publisher || null,
          year: year ? Number(year) : null,
          genres: array(genres),
          cover: cover || null,
          status,
        });
        const group: Group = groups.get(id) ?? {
          id,
          data,
          date: date || null,
          copies: new Map(),
          lines: [],
        };
        if (
          JSON.stringify(data) !== JSON.stringify(group.data) ||
          group.date !== (date || null)
        )
          throw new Problem("Описание отличается от первой строки издания");
        field = "copy_id";
        if (idCopy || inventory || condition || location || note) {
          z.uuid().parse(idCopy);
          if (group.copies.has(idCopy))
            throw new Problem("Повтор ключа экземпляра");
          if (group.lines.length && !group.copies.size)
            throw new Problem("Указана запись без экземпляров");
          if (
            inventory &&
            [...group.copies.values()].some((c) => c.inventory === inventory)
          )
            throw new Problem("Повтор инвентарного номера");
          group.copies.set(
            idCopy,
            copy.parse({
              condition,
              location,
              note: note || null,
              inventory: inventory || null,
            }),
          );
        } else if (group.lines.length)
          throw new Problem("Повтор пустой строки издания");
        group.lines.push(line);
        groups.set(id, group);
      } catch (e) {
        if (e instanceof z.ZodError) {
          const key = String(e.issues[0]?.path[0] ?? field);
          reject(
            line,
            key === "status"
              ? "reading_status"
              : key === "dateRead"
                ? "date_read"
                : key,
            "Недопустимое значение",
          );
        } else if (e instanceof Problem) reject(line, field, e.message);
        else throw e;
      }
    }
    for (const g of groups.values()) {
      try {
        await this.store.transaction(uid, async (tx) => {
          const entry = await register(tx, uid, g.data);
          if (g.date) await tx.setDate(uid, entry.id, g.date);
          for (const c of g.copies.values()) await tx.append(uid, entry.id, c);
        });
        result.accepted += g.lines.length;
      } catch (e) {
        if (e instanceof Problem)
          for (const line of g.lines) reject(line, "isbn13", e.message);
        else if ((e as { code: string }).code === "23505")
          for (const line of g.lines)
            reject(line, "inventory_code", "Номер занят. Группа не загружена.");
        else throw e;
      }
    }
    result.errors.sort((a, b) => a.line - b.line);
    await this.store.log(uid, result);
    return result;
  }
}
