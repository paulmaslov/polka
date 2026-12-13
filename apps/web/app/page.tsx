"use client";
import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import {
  ArrowDownUp,
  ArrowLeftRight,
  BookOpen,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  LibraryBig,
  List,
  LogOut,
  MapPin,
  Menu,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  conditions,
  Entry,
  Page,
  Query,
  stages,
  Status,
  Summary,
  User,
} from "../../../contracts/catalog";
import { libraryStore, params, defaults } from "../components/store";
import { api, ApiError, initial, message } from "../components/api";
import {
  Cover,
  Done,
  ErrorText,
  Sheet,
  StatusMenu,
} from "../components/common";
import { BookForm, Detail, SignIn, Transfer } from "../components/forms";
type Panel =
  "add" | "edit" | "transfer" | "filters" | "detail" | "duplicate" | null;
const groups = [
  ["total", "Все книги", LibraryBig],
  ["READING", "Читаю", BookOpen],
  ["WANT", "Хочу прочитать", Bookmark],
  ["READ", "Прочитано", CheckCircle2],
] as const;
const ordering = {
  new: "Сначала новые",
  title: "По названию",
  author: "По автору",
  year: "По году издания",
};
function amount(n: number, forms: string[]) {
  return (
    n +
    " " +
    forms[
      n % 100 > 10 && n % 100 < 15
        ? 2
        : n % 10 === 1
          ? 0
          : n % 10 > 1 && n % 10 < 5
            ? 1
            : 2
    ]
  );
}
export default function Home() {
  const [store] = useState(libraryStore);
  const { query, mode, setMode, filter, reset } = useStore(store);
  const [user, login] = useState<User | null>(),
    [demo, allowDemo] = useState(false),
    [panel, open] = useState<Panel>(null),
    [selected, select] = useState<Entry>(),
    [drawer, menu] = useState(false);
  const [data, books] = useState<Page>(),
    [stats, summarize] = useState<Summary>(),
    [revision, rev] = useState(0),
    [notice, notify] = useState(""),
    [error, err] = useState(""),
    [loading, pending] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const [shortcut, setShortcut] = useState<"Meta+K" | "Control+K">();
  const refresh = () => rev((v) => v + 1);
  useEffect(() => {
    if (localStorage.getItem("layout") === "list") setMode("list");
    initial()
      .then((r) => {
        login(r.user);
        allowDemo(r.demo);
      })
      .catch((e) => err(message(e)));
    const apple = /^(Mac|iPhone|iPad|iPod)/.test(navigator.platform);
    setShortcut(apple ? "Meta+K" : "Control+K");
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") menu(false);
      const modifier = apple
        ? e.metaKey && !e.ctrlKey
        : e.ctrlKey && !e.metaKey;
      if (
        modifier &&
        !e.altKey &&
        !e.shiftKey &&
        !e.isComposing &&
        !e.defaultPrevented &&
        (e.code === "KeyK" || e.key.toLowerCase() === "k") &&
        search.current &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        menu(false);
        search.current.focus();
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [setMode]);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    api<Summary>("catalog/summary")
      .then((s) => {
        if (alive) summarize(s);
      })
      .catch((e) => {
        if (alive) err(message(e));
      });
    return () => {
      alive = false;
    };
  }, [user, revision]);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    pending(true);
    err("");
    const id = setTimeout(
      () =>
        api<Page>("catalog?" + params(query))
          .then((p) => {
            if (!alive) return;
            if (!p.items.length && query.page > 1) {
              filter({ page: 1 });
              return;
            }
            books(p);
          })
          .catch((e) => {
            if (!alive) return;
            if (e instanceof ApiError && e.status === 401) {
              login(null);
              books(undefined);
              summarize(undefined);
            } else err(message(e));
          })
          .finally(() => {
            if (alive) pending(false);
          }),
      query.text ? 150 : 0,
    );
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [query, revision, user, filter]);
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => notify(""), 2600);
      return () => clearTimeout(id);
    }
  }, [notice]);
  const close = () => open(null);
  function finish(text: string) {
    close();
    notify(text);
    refresh();
  }
  function detail(book: Entry) {
    select(book);
    open("detail");
  }
  async function mark(b: Entry, status: Status) {
    try {
      await api("user-books/" + b.id + "/status", "PATCH", { status });
      notify("Статус изменён");
      refresh();
    } catch (e) {
      err(message(e));
    }
  }
  async function logout() {
    if (
      !user?.email &&
      !confirm(
        "Покинуть демобиблиотеку? Чтобы сохранить свои записи, сначала выгрузите их в CSV.",
      )
    )
      return;
    try {
      await api("auth/logout", "POST");
      localStorage.setItem("signedOut", "1");
      login(null);
      books(undefined);
      summarize(undefined);
      select(undefined);
      menu(false);
      reset();
      close();
      err("");
    } catch (e) {
      err(message(e));
    }
  }
  if (user === undefined)
    return (
      <div className="welcome">
        <div className="text-center">
          <h2>Полка</h2>
          {error ? (
            <>
              <ErrorText text={error} />
              <button
                className="secondary mt-4"
                onClick={() => location.reload()}
              >
                Повторить
              </button>
            </>
          ) : (
            <p className="hint mt-2">Открываем библиотеку…</p>
          )}
        </div>
      </div>
    );
  if (!user) return <SignIn demo={demo} done={login} />;
  const current = query.status ?? "total";
  const title =
    query.location ?? (query.status ? stages[query.status] : "Моя библиотека");
  const filtersActive = Boolean(
    query.location || query.condition || query.genre,
  );
  const subset = filtersActive || query.text || query.status;
  return (
    <div className="shell">
      {drawer && (
        <button
          aria-label="Закрыть меню"
          className="shade"
          onClick={() => menu(false)}
        />
      )}
      <aside className={drawer ? "shown" : ""}>
        <div className="brand">
          <img src="/mark.svg" width={34} alt="" />
          Полка
          <button
            aria-label="Закрыть навигацию"
            className="mobile iconbtn ml-auto"
            onClick={() => menu(false)}
          >
            <X />
          </button>
        </div>
        <nav>
          <h5>Библиотека</h5>
          {groups.map(([id, text, Icon]) => (
            <button
              key={id}
              className={current === id && !query.location ? "active" : ""}
              onClick={() => {
                filter({
                  ...defaults,
                  status: id === "total" ? undefined : id,
                  genre: undefined,
                  location: undefined,
                  condition: undefined,
                  order: query.order,
                });
                menu(false);
              }}
            >
              <Icon size={19} />
              {text}
              <span>{stats?.[id]}</span>
            </button>
          ))}
          {!!stats?.locations.length && <h5>Места хранения</h5>}
          {stats?.locations.map((l) => (
            <button
              key={l}
              className={query.location === l ? "active" : ""}
              onClick={() => {
                filter({
                  location: l,
                  status: undefined,
                  text: "",
                  genre: undefined,
                  condition: undefined,
                });
                menu(false);
              }}
            >
              <MapPin size={18} />
              <span className="truncate place">{l}</span>
            </button>
          ))}
        </nav>
        <div className="foot">
          <button
            className="exchange"
            onClick={() => {
              open("transfer");
              menu(false);
            }}
          >
            <ArrowLeftRight size={18} />
            Импорт и экспорт
          </button>
          <div className="account">
            <div className="avatar">
              {user.email ? user.email[0].toUpperCase() : "Д"}
            </div>
            <div className="min-w-0">
              <b className="block truncate">{user.email ?? "Демо-профиль"}</b>
              {user.email ? (
                <small>Личная библиотека</small>
              ) : (
                <button className="textbtn" onClick={logout}>
                  Войти в аккаунт
                </button>
              )}
            </div>
            <button
              onClick={logout}
              className="iconbtn ml-auto"
              title="Выйти"
              aria-label="Выйти"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      <main>
        <div className="top">
          <button
            className="iconbtn mobile"
            aria-label="Меню"
            onClick={() => menu(true)}
          >
            <Menu />
          </button>
          <div className="search">
            <Search size={19} />
            <input
              ref={search}
              type="text"
              placeholder="Поиск по названию, автору или ISBN"
              aria-label="Поиск"
              aria-keyshortcuts={shortcut}
              value={query.text}
              onChange={(e) => filter({ text: e.target.value })}
            />
            {query.text ? (
              <button
                onClick={() => filter({ text: "" })}
                aria-label="Очистить поиск"
              >
                <X size={16} />
              </button>
            ) : (
              shortcut && (
                <kbd aria-hidden="true">
                  {shortcut === "Meta+K" ? "⌘ K" : "Ctrl + K"}
                </kbd>
              )
            )}
          </div>
          <button
            className="primary add"
            aria-label="Добавить книгу"
            onClick={() => {
              select(undefined);
              open("add");
            }}
          >
            <Plus size={20} />
            <span>Добавить книгу</span>
          </button>
        </div>
        <div className="headrow">
          <div className="min-w-0">
            <h1>{title}</h1>
            <div className="subheading" aria-live="polite">
              {stats &&
                data &&
                (subset ? (
                  "Найдено " +
                  amount(data.total, ["издание", "издания", "изданий"])
                ) : (
                  <>
                    {amount(stats.total, ["издание", "издания", "изданий"])}
                    <span>·</span>
                    {amount(stats.copies, [
                      "экземпляр",
                      "экземпляра",
                      "экземпляров",
                    ])}
                  </>
                ))}
            </div>
          </div>
          <div className="tools">
            <label className="sort">
              <ArrowDownUp size={16} />
              {ordering[query.order]}
              <ChevronDown size={14} />
              <select
                aria-label="Сортировка"
                value={query.order}
                onChange={(e) =>
                  filter({ order: e.target.value as Query["order"] })
                }
              >
                {Object.entries(ordering).map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <button
              className={"secondary filters " + (filtersActive ? "on" : "")}
              onClick={() => open("filters")}
            >
              <SlidersHorizontal size={16} />
              Фильтры
            </button>
            <div className="seg">
              <button
                aria-label="Сетка"
                aria-pressed={mode === "grid"}
                onClick={() => setMode("grid")}
              >
                <LayoutGrid size={18} />
              </button>
              <button
                aria-label="Список"
                aria-pressed={mode === "list"}
                onClick={() => setMode("list")}
              >
                <List size={19} />
              </button>
            </div>
          </div>
        </div>
        {filtersActive && (
          <div className="applied">
            <span>
              {[
                query.location,
                query.genre,
                query.condition && conditions[query.condition],
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <button
              className="textbtn"
              onClick={() =>
                filter({
                  location: undefined,
                  genre: undefined,
                  condition: undefined,
                })
              }
            >
              Сбросить <X size={14} />
            </button>
          </div>
        )}
        {error && (
          <div>
            <ErrorText text={error} />
            <button className="textbtn mt-2" onClick={refresh}>
              Повторить
            </button>
          </div>
        )}
        <div className={"shelf " + mode} aria-busy={loading}>
          {data?.items.map((b) => (
            <article key={b.id}>
              <button
                onClick={() => detail(b)}
                className="book"
                aria-label={"Открыть «" + b.title + "»"}
              >
                <Cover key={b.cover} book={b} />
                <div className="book-info">
                  <h3 title={b.title}>{b.title}</h3>
                  <p title={b.authors.join(", ")}>{b.authors.join(", ")}</p>
                </div>
              </button>
              {mode === "list" && (
                <small className="where">
                  {[...new Set(b.copies.map((c) => c.location))].join(", ") ||
                    "Нет экземпляров"}
                </small>
              )}
              <StatusMenu book={b} change={(s) => mark(b, s)} />
            </article>
          ))}
        </div>
        {!loading && !error && data && !data.total && (
          <div className="empty">
            <BookOpen size={42} strokeWidth={1.3} />
            <h2>{subset ? "Книг не найдено" : "Здесь будут ваши книги"}</h2>
            <p>
              {subset
                ? "Попробуйте изменить запрос или сбросить фильтры."
                : "Добавьте книгу по ISBN или заполните карточку вручную."}
            </p>
            <button
              className="secondary"
              onClick={() => (subset ? reset() : open("add"))}
            >
              {subset ? "Сбросить поиск" : "Добавить первую книгу"}
            </button>
          </div>
        )}
        {data && data.total > data.pageSize && (
          <div className="flex items-center justify-center gap-6 py-10">
            {[-1, 1].map((n) => (
              <button
                className="secondary"
                key={n}
                disabled={
                  n === -1
                    ? query.page === 1
                    : query.page * data.pageSize >= data.total
                }
                onClick={() => {
                  filter({ page: query.page + n });
                  window.scrollTo(0, 0);
                }}
              >
                {n < 0 ? (
                  <>
                    <ChevronLeft size={16} />
                    Назад
                  </>
                ) : (
                  <>
                    Далее
                    <ChevronRight size={16} />
                  </>
                )}
              </button>
            ))}
          </div>
        )}
      </main>
      {panel === "filters" && (
        <Sheet title="Фильтры" close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget));
              filter(
                Object.fromEntries(
                  Object.entries(f).map(([k, v]) => [k, v || undefined]),
                ),
              );
              close();
            }}
          >
            {(
              [
                ["status", "Статус чтения", Object.entries(stages)],
                ["genre", "Жанр", stats?.genres.map((s) => [s, s]) ?? []],
                [
                  "location",
                  "Место хранения",
                  stats?.locations.map((s) => [s, s]) ?? [],
                ],
                ["condition", "Состояние", Object.entries(conditions)],
              ] as const
            ).map(([name, label, opts]) => (
              <label key={name}>
                {label}
                <select name={name} defaultValue={query[name] ?? ""}>
                  <option value="">Все</option>
                  {opts.map(([v, t]) => (
                    <option key={v} value={v}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <div className="flex items-center justify-between">
              <button
                type="button"
                className="textbtn"
                onClick={() => {
                  filter({
                    location: undefined,
                    status: undefined,
                    condition: undefined,
                    genre: undefined,
                  });
                  close();
                }}
              >
                Сбросить
              </button>
              <button className="primary">Применить</button>
            </div>
          </form>
        </Sheet>
      )}
      {(panel === "add" || panel === "edit") && (
        <BookForm
          book={panel === "edit" ? selected : undefined}
          close={() => (panel === "edit" ? open("detail") : close())}
          saved={(b) => {
            detail(b);
            refresh();
          }}
          show={async (id) => {
            try {
              select(await api<Entry>("user-books/" + id));
              open("duplicate");
            } catch (e) {
              err(message(e));
              close();
            }
          }}
        />
      )}
      {(panel === "detail" || panel === "duplicate") && selected && (
        <Detail
          book={selected}
          initialCopy={panel === "duplicate"}
          edit={() => open("edit")}
          refresh={(b) => {
            detail(b);
            refresh();
          }}
          remove={() => finish("Запись удалена")}
          close={close}
          locations={stats?.locations ?? []}
        />
      )}
      {panel === "transfer" && (
        <Transfer query={query} changed={refresh} close={close} />
      )}
      {notice && <Done>{notice}</Done>}
    </div>
  );
}
