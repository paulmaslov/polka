import { FormEvent, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Camera,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  conditions,
  Entry,
  Item,
  Metadata,
  Query,
  Report,
  stages,
  User,
} from "../../../contracts/catalog";
import { api, ApiError, message } from "./api";
import { Cover, ErrorText, Sheet } from "./common";
import { params } from "./store";
import { Scanner } from "./scanner";
type Close = { close: () => void };
export function SignIn({
  demo,
  done,
}: {
  demo: boolean;
  done: (u: User) => void;
}) {
  const [create, set] = useState(false),
    [busy, wait] = useState(false),
    [error, err] = useState("");
  async function submit(action: string, data?: FormData) {
    wait(true);
    err("");
    try {
      const user = await api<User>(
        "auth/" + action,
        "POST",
        data ? Object.fromEntries(data) : {},
      );
      localStorage.removeItem("signedOut");
      done(user);
    } catch (e) {
      err(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="welcome">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(create ? "register" : "login", new FormData(e.currentTarget));
        }}
      >
        <div className="brand">
          <img src="/mark.svg" width={34} alt="" />
          Полка
        </div>
        <h2>{create ? "Создать библиотеку" : "Вход в библиотеку"}</h2>
        <label>
          Электронная почта
          <input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="name@example.com"
            required
          />
        </label>
        <label>
          Пароль
          <input
            type="password"
            name="password"
            required
            minLength={8}
            maxLength={160}
            placeholder="Не менее 8 символов"
            autoComplete={create ? "new-password" : "current-password"}
          />
        </label>
        <ErrorText text={error} />
        <button className="primary w-full" disabled={busy}>
          {create ? "Зарегистрироваться" : "Войти"}
        </button>
        <button
          className="textbtn"
          type="button"
          onClick={() => {
            set(!create);
            err("");
          }}
        >
          {create ? "У меня есть аккаунт" : "Создать аккаунт"}
        </button>
        {demo && (
          <button
            type="button"
            disabled={busy}
            className="secondary w-full"
            onClick={() => submit("demo")}
          >
            Открыть демобиблиотеку
          </button>
        )}
      </form>
    </div>
  );
}
const split = (s: string) =>
  s
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean);
export function BookForm({
  book,
  close,
  saved,
  show,
}: {
  book?: Entry;
  saved: (b: Entry) => void;
  show: (id: string) => void;
} & Close) {
  const [fields, set] = useState({
    isbn: book?.isbn ?? "",
    title: book?.title ?? "",
    authors: book?.authors.join(", ") ?? "",
    publisher: book?.publisher ?? "",
    year: String(book?.year ?? ""),
    genres: book?.genres.join(", ") ?? "",
    cover: book?.cover ?? null,
    status: book?.status ?? "WANT",
  });
  const [error, err] = useState(""),
    [busy, wait] = useState(false),
    [camera, scan] = useState(false),
    [hint, hintText] = useState("");
  const [match, duplicate] = useState<string>();
  function field(key: keyof typeof fields) {
    return {
      value: fields[key] ?? "",
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
      ) => {
        set({ ...fields, [key]: e.target.value });
        duplicate(undefined);
        err("");
        if (key === "isbn") hintText("");
      },
    };
  }
  async function lookup(isbn: string) {
    scan(false);
    wait(true);
    err("");
    duplicate(undefined);
    hintText("Ищем издание…");
    set((f) => ({ ...f, isbn }));
    try {
      const d = await api<Metadata>(
        "books/lookup?isbn=" + encodeURIComponent(isbn),
      );
      set((f) => ({
        ...f,
        isbn: d.isbn,
        title: d.title ?? "",
        authors: d.authors?.join(", ") ?? "",
        year: String(d.year ?? ""),
        publisher: d.publisher ?? "",
        genres: d.genres?.join(", ") ?? "",
        cover: d.cover ?? null,
      }));
      hintText("Сверьте описание с книгой и дополните пустые поля.");
    } catch (e) {
      hintText("");
      err(message(e));
    } finally {
      wait(false);
    }
  }
  async function save(distinct = false) {
    wait(true);
    err("");
    try {
      const description = {
        title: fields.title.trim(),
        authors: split(fields.authors),
        genres: split(fields.genres),
        publisher: fields.publisher.trim() || null,
        year: Number(fields.year) || null,
        cover: fields.cover,
      };
      if (!description.title || !description.authors.length) {
        err("Укажите название и автора");
        return;
      }
      const diff = Object.fromEntries(
        Object.entries(description).filter(
          ([k, v]) =>
            JSON.stringify(book?.[k as keyof Entry] ?? null) !==
            JSON.stringify(v),
        ),
      );
      if (book && !Object.keys(diff).length) {
        close();
        return;
      }
      const entry = book
        ? await api<Entry>("user-books/" + book.id, "PATCH", diff)
        : await api<Entry>("user-books", "POST", {
            ...description,
            isbn: fields.isbn.trim() || null,
            status: fields.status,
            distinct,
          });
      saved(entry);
    } catch (e) {
      if (e instanceof ApiError) duplicate(e.entryId);
      err(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Sheet title={book ? "Изменить описание" : "Добавить книгу"} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        {!book && (
          <div className="lookup">
            <label htmlFor="isbn">
              ISBN <small>необязательно</small>
            </label>
            <div className="flex items-center gap-2">
              <input
                id="isbn"
                disabled={busy}
                {...field("isbn")}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (fields.isbn) lookup(fields.isbn);
                  }
                }}
                placeholder="Номер с обложки"
              />
              <button
                type="button"
                className="secondary"
                disabled={!fields.isbn || busy}
                onClick={() => lookup(fields.isbn)}
              >
                Найти
              </button>
              <button
                type="button"
                className="secondary square"
                disabled={busy}
                title="Сканировать ISBN"
                aria-label="Сканировать ISBN"
                onClick={() => scan(!camera)}
              >
                {camera ? <X size={19} /> : <Camera size={19} />}
              </button>
            </div>
            {camera && (
              <Scanner
                found={lookup}
                fail={() => {
                  scan(false);
                  err("Камера недоступна. Введите ISBN вручную.");
                }}
              />
            )}
            {hint && (
              <p className="hint" role="status">
                {hint}
              </p>
            )}
          </div>
        )}
        <ErrorText text={error} />
        {match && (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="secondary"
              onClick={() => show(match)}
            >
              Открыть запись и добавить экземпляр
            </button>
            {!fields.isbn && (
              <button
                type="button"
                disabled={busy}
                className="textbtn"
                onClick={() => save(true)}
              >
                Это другое издание
              </button>
            )}
          </div>
        )}
        <fieldset disabled={busy} className="grid gap-4">
          <label>
            Название
            <input
              {...field("title")}
              required
              maxLength={400}
              placeholder="Название книги"
            />
          </label>
          <label>
            Автор
            <input
              {...field("authors")}
              required
              placeholder="Несколько авторов через запятую"
            />
          </label>
          <div className="grid grid-cols-[2fr_1fr] gap-3">
            <label>
              Издательство
              <input {...field("publisher")} placeholder="Не указано" />
            </label>
            <label>
              Год
              <input
                {...field("year")}
                type="number"
                min={1}
                max={9999}
                placeholder="Год"
              />
            </label>
          </div>
          <label>
            Жанры
            <input
              {...field("genres")}
              placeholder="Например, роман, фантастика"
            />
          </label>
          {!book && (
            <label>
              Статус чтения
              <select {...field("status")}>
                {Object.entries(stages).map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          )}
        </fieldset>
        <button className="primary w-full" disabled={busy}>
          {book ? "Сохранить изменения" : "Добавить в библиотеку"}
        </button>
      </form>
    </Sheet>
  );
}
export function Detail({
  book,
  edit,
  remove,
  locations,
  refresh,
  close,
  initialCopy = false,
}: {
  book: Entry;
  edit: () => void;
  remove: () => void;
  locations: string[];
  refresh: (b: Entry) => void;
  initialCopy?: boolean;
} & Close) {
  const [copy, setCopy] = useState<Item | null | undefined>(
      initialCopy ? null : undefined,
    ),
    [error, err] = useState(""),
    [busy, wait] = useState(false);
  const base = "user-books/" + book.id;
  async function act(task: () => Promise<void>) {
    wait(true);
    err("");
    try {
      await task();
    } catch (e) {
      err(message(e));
    } finally {
      wait(false);
    }
  }
  const reload = async () => {
    const b = await api<Entry>(base);
    setCopy(undefined);
    refresh(b);
  };
  function saveCopy(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    act(async () => {
      await api(
        copy ? "copies/" + copy.copyId : base + "/copies",
        copy ? "PATCH" : "POST",
        { ...data, inventory: data.inventory || null, note: data.note || null },
      );
      await reload();
    });
  }
  if (copy !== undefined)
    return (
      <Sheet
        title={copy ? "Изменить экземпляр" : "Новый экземпляр"}
        close={() => {
          setCopy(undefined);
          err("");
        }}
      >
        <p className="hint">{book.title}</p>
        <form onSubmit={saveCopy}>
          <label>
            Место хранения
            <input
              autoFocus
              required
              name="location"
              list="places"
              defaultValue={copy?.location}
              placeholder="Например, гостиная"
            />
            <datalist id="places">
              {locations.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </datalist>
          </label>
          <label>
            Состояние
            <select name="condition" defaultValue={copy?.condition ?? "GOOD"}>
              {Object.entries(conditions).map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label>
            Инвентарный номер
            <input
              name="inventory"
              defaultValue={copy?.inventory ?? ""}
              placeholder="Например, Б-001"
            />
          </label>
          <label>
            Примечание
            <textarea
              name="note"
              maxLength={1200}
              defaultValue={copy?.note ?? ""}
            />
          </label>
          <ErrorText text={error} />
          <button className="primary" disabled={busy}>
            Сохранить экземпляр
          </button>
        </form>
      </Sheet>
    );
  return (
    <Sheet title="О книге" close={close}>
      <div className="details flex gap-5">
        <Cover key={book.cover} book={book} />
        <div className="min-w-0">
          <h3>{book.title}</h3>
          <p>{book.authors.join(", ")}</p>
          <small>
            {[book.publisher, book.year].filter(Boolean).join(", ")}
          </small>
          {book.isbn && <small>ISBN {book.isbn}</small>}
          <small>{book.genres.join(" · ")}</small>
          <button onClick={edit} className="textbtn mt-2">
            <Pencil size={14} /> Изменить
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 my-5">
        <label>
          Статус чтения
          <select
            disabled={busy}
            value={book.status}
            onChange={(e) => {
              const status = e.target.value;
              act(async () =>
                refresh(
                  await api<Entry>(base + "/status", "PATCH", { status }),
                ),
              );
            }}
          >
            {Object.entries(stages).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        {book.status === "READ" && (
          <label>
            Дата прочтения
            <input
              type="date"
              disabled={busy}
              value={book.dateRead ?? ""}
              onChange={(e) => {
                const dateRead = e.target.value || null;
                act(async () =>
                  refresh(
                    await api<Entry>(base + "/status", "PATCH", {
                      status: "READ",
                      dateRead,
                    }),
                  ),
                );
              }}
            />
          </label>
        )}
      </div>
      <h4>Экземпляры · {book.copies.length}</h4>
      {book.copies.map((c) => (
        <div key={c.copyId} className="copyline">
          <MapPin size={17} />
          <button
            className="text-left min-w-0 flex-1"
            onClick={() => setCopy(c)}
          >
            <strong>{c.location}</strong>
            <small>
              {[conditions[c.condition], c.inventory, c.note]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </button>
          <button
            className="iconbtn"
            aria-label={"Изменить экземпляр " + c.location}
            onClick={() => setCopy(c)}
          >
            <Pencil size={16} />
          </button>
          <button
            className="iconbtn danger"
            disabled={busy}
            aria-label={"Удалить экземпляр " + c.location}
            onClick={() => {
              if (
                confirm(
                  "Удалить экземпляр " +
                    (c.inventory ?? "") +
                    " из места «" +
                    c.location +
                    "»?",
                )
              )
                act(async () => {
                  await api("copies/" + c.copyId, "DELETE");
                  await reload();
                });
            }}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <ErrorText text={error} />
      <button className="secondary w-full mt-3" onClick={() => setCopy(null)}>
        <Plus size={17} />
        Добавить экземпляр
      </button>
      <button
        className="textbtn danger mx-auto mt-5"
        disabled={busy}
        onClick={() => {
          if (
            confirm(
              "Удалить «" +
                book.title +
                "» из библиотеки? Экземпляров: " +
                book.copies.length,
            )
          )
            act(async () => {
              await api(base, "DELETE");
              remove();
            });
        }}
      >
        Удалить из библиотеки
      </button>
    </Sheet>
  );
}
export function Transfer({
  query,
  changed,
  close,
}: { query: Query; changed: () => void } & Close) {
  const [report, set] = useState<Report>(),
    [busy, wait] = useState(false),
    [error, err] = useState("");
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const file = new FormData(e.currentTarget).get("file") as File;
    set(undefined);
    err("");
    if (file.size > 5 * 1024 * 1024) {
      err("Размер файла превышает 5 МБ");
      return;
    }
    wait(true);
    try {
      const r = await api<Report>("catalog/import", "POST", await file.text());
      set(r);
      changed();
    } catch (e) {
      err(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Sheet title="Импорт и экспорт" close={close}>
      <p className="hint mb-4">
        Выгружаются все книги по текущим фильтрам, включая экземпляры и отметки
        о чтении.
      </p>
      <a
        href={"/api/catalog/export.csv?" + params(query)}
        className="secondary w-full"
        download
      >
        <ArrowDownToLine size={17} />
        Скачать CSV
      </a>
      <form className="mt-6" onSubmit={send}>
        <label>
          Загрузить каталог из CSV
          <input
            name="file"
            type="file"
            required
            accept=".csv,text/csv"
            className="file:font-semibold file:mr-3"
          />
        </label>
        <small>
          Формат выгрузки «Полки», UTF-8, до 5 МБ. Существующие записи
          сохраняются.
        </small>
        <button className="primary" disabled={busy}>
          <ArrowUpFromLine size={17} />
          {busy ? "Загружаем…" : "Загрузить CSV"}
        </button>
        <ErrorText text={error} />
        {report && (
          <div role="status">
            Принято строк — {report.accepted}, пропущено — {report.skipped}.
            {report.errors.map((e) => (
              <p className="error" key={e.line}>
                Строка {e.line}, {e.field} — {e.reason}
              </p>
            ))}
          </div>
        )}
      </form>
    </Sheet>
  );
}
