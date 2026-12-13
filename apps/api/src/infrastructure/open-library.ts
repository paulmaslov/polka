import { Source } from "../application/ports";
import { Problem } from "../domain/library";
import { Metadata } from "../../../../contracts/catalog";
type Edition = {
  title?: string;
  publishers?: string[];
  publish_date?: string;
  covers?: number[];
  authors?: { key: string }[];
};
export class OpenLibrary implements Source {
  private next = 0;
  private async read<T>(path: string): Promise<T> {
    const delay = Math.max(0, this.next - Date.now());
    if (delay > 5000)
      throw new Problem(
        "Источник занят. Повторите поиск позже или заполните поля вручную.",
        503,
      );
    this.next = Date.now() + delay + 1050;
    if (delay) await new Promise((r) => setTimeout(r, delay));
    const response = await fetch("https://openlibrary.org" + path + ".json", {
      headers: {
        "User-Agent": process.env.OPEN_LIBRARY_AGENT || "PolkaLibrary/1.0",
      },
      signal: AbortSignal.timeout(6000),
    });
    if (response.status === 404)
      throw new Problem("Книга не найдена. Заполните карточку вручную.", 404);
    if (!response.ok) throw Error();
    return response.json() as Promise<T>;
  }
  async fetch(isbn: string): Promise<Metadata> {
    try {
      const ed = await this.read<Edition>("/isbn/" + isbn);
      const keys = [
        ...new Set(
          (ed.authors || [])
            .map((a) => a.key)
            .filter((k) => /^\/authors\/OL\d+A$/.test(k)),
        ),
      ];
      const authors = await Promise.all(
        keys
          .slice(0, 4)
          .map(async (key) => (await this.read<{ name: string }>(key)).name)
          .map((p) => p.catch(() => "")),
      );
      const cover = ed.covers?.find((n) => n > 0);
      return {
        title: ed.title ?? "",
        authors: authors.filter(Boolean),
        isbn,
        publisher: ed.publishers?.[0] ?? null,
        year: Number(ed.publish_date?.match(/\b\d{4}\b/)?.[0]) || null,
        cover: cover
          ? "https://covers.openlibrary.org/b/id/" + cover + "-L.jpg"
          : null,
      };
    } catch (e) {
      if (e instanceof Problem) throw e;
      throw new Problem(
        "Каталог Open Library недоступен. Можно заполнить карточку вручную.",
        503,
      );
    }
  }
}
