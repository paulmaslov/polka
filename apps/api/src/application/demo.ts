import { Store } from "./ports";
import { Status } from "../../../../contracts/catalog";
const demo: [string, string, string, string, Status, string?][] = [
  ["dune", "Дюна", "Фрэнк Герберт", "Фантастика", "READING", "Гостиная"],
  [
    "master",
    "Мастер и Маргарита",
    "Михаил Булгаков",
    "Роман",
    "READ",
    "Кабинет",
  ],
  ["solaris", "Солярис", "Станислав Лем", "Фантастика", "WANT"],
  [
    "forest",
    "Норвежский лес",
    "Харуки Мураками",
    "Роман",
    "READING",
    "Спальня",
  ],
  ["orwell", "1984", "Джордж Оруэлл", "Антиутопия", "READ", "Кабинет"],
  [
    "prince",
    "Маленький принц",
    "Антуан де Сент-Экзюпери",
    "Сказка",
    "READ",
    "Гостиная",
  ],
  [
    "picnic",
    "Пикник на обочине",
    "Аркадий и Борис Стругацкие",
    "Фантастика",
    "WANT",
  ],
  [
    "pride",
    "Гордость и предубеждение",
    "Джейн Остин",
    "Роман",
    "READING",
    "Спальня",
  ],
  [
    "mars",
    "Марсианские хроники",
    "Рэй Брэдбери",
    "Фантастика",
    "READ",
    "Гостиная",
  ],
  ["crime", "Преступление и наказание", "Фёдор Достоевский", "Роман", "WANT"],
  [
    "monday",
    "Понедельник начинается в субботу",
    "Аркадий и Борис Стругацкие",
    "Фантастика",
    "READING",
    "Кабинет",
  ],
  ["waves", "Старик и море", "Эрнест Хемингуэй", "Повесть", "READ", "Гостиная"],
];
export async function examples(store: Store, uid: string) {
  for (const [cover, title, author, genre, status, location] of [
    ...demo,
  ].reverse()) {
    await store.transaction(uid, async (tx) => {
      const e = await tx.insert(uid, {
        title,
        authors: [author],
        genres: [genre],
        status,
        distinct: false,
        cover: "/covers/" + cover + ".svg",
      });
      if (location) await tx.append(uid, e.id, { condition: "GOOD", location });
      if (cover === "master")
        await tx.append(uid, e.id, { condition: "NEW", location: "Гостиная" });
    });
  }
}
