import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import { createApp } from "../dist/apps/api/src/main.js";
const title = "Fantastic Mr. Fox",
  isbn = "9780140328721";
const fixture = {
  title,
  isbn,
  authors: ["Roald Dahl"],
  publisher: "Puffin",
  year: 1988,
};
const source = { fetch: async (number) => ({ ...fixture, isbn: number }) };
let app, one, two;
const user = { email: randomUUID() + "@example.com", password: randomUUID() };
const post = (a, p, data = {}) =>
  a
    .post("/api/" + p)
    .set("x-polka", "1")
    .send(data);
const patch = (a, p, data) =>
  a
    .patch("/api/" + p)
    .set("x-polka", "1")
    .send(data);
const del = (a, p) => a.delete("/api/" + p).set("x-polka", "1");
before(async () => {
  app = await createApp(source);
  await app.init();
  one = request.agent(app.getHttpServer());
  two = request.agent(app.getHttpServer());
  await post(one, "auth/register", user).expect(201);
  await post(two, "auth/register", {
    ...user,
    email: randomUUID() + "@example.com",
  }).expect(201);
});
after(async () => await app.close());
test("F-01/08 R-01/04 S-01 — нормализация, замена источника и конкурентное создание", async () => {
  const found = await one
    .get("/api/books/lookup?isbn=0-14-032872-6")
    .expect(200);
  assert.deepEqual(found.body, fixture);
  await one.get("/api/books/lookup?isbn=9780140328722").expect(422);
  const create = () => post(one, "user-books", { ...fixture, status: "READ" });
  const rs = await Promise.all([create(), create()]);
  assert.deepEqual(rs.map((r) => r.status).sort(), [201, 409]);
  assert.equal(
    rs.find((r) => r.status === 201).body.id,
    rs.find((r) => r.status === 409).body.entryId,
  );
});
test("F-03/11 О-01 — разделение личных данных и сохранение статуса", async () => {
  const a = (await one.get("/api/catalog")).body.items[0];
  const b = (
    await post(two, "user-books", { ...fixture, status: "WANT" }).expect(201)
  ).body;
  await patch(two, "user-books/" + a.id, { title: "Чужое" }).expect(404);
  await patch(one, "user-books/" + a.id, { title: "Свой заголовок" }).expect(
    200,
  );
  const other = (await two.get("/api/user-books/" + b.id)).body;
  assert.equal(other.title, title);
  await patch(one, "user-books/" + a.id + "/status", {
    status: "READING",
  }).expect(200);
  await post(one, "auth/logout").expect(204);
  await one.get("/api/catalog").expect(401);
  await post(one, "auth/login", user).expect(201);
  const current = (await one.get("/api/user-books/" + a.id)).body;
  assert.equal(current.title, "Свой заголовок");
  assert.equal(current.status, "READING");
});
test("F-02/04/05/06/12/13 — одна запись, две копии, отбор по одной копии, удаление", async () => {
  const book = (
    await post(one, "user-books", {
      title: "Мастер и Маргарита",
      authors: ["Михаил Булгаков"],
      status: "READ",
    }).expect(201)
  ).body;
  const url = "user-books/" + book.id;
  const c1 = { inventory: "Б-001", location: "Гостиная", condition: "NEW" };
  const c2 = { inventory: "Б-002", location: "Кабинет", condition: "WORN" };
  const first = (await post(one, url + "/copies", c1).expect(201)).body;
  const second = (await post(one, url + "/copies", c2).expect(201)).body;
  const q = { location: "Кабинет", condition: "NEW", order: "title" };
  assert.equal(
    (await one.get("/api/catalog").query(q).expect(200)).body.total,
    0,
  );
  await patch(one, "copies/" + second.copyId, {
    ...c2,
    location: "Спальня",
    condition: "GOOD",
  }).expect(200);
  assert.equal(
    (await one.get("/api/" + url)).body.copies[0].location,
    "Гостиная",
  );
  await del(one, "copies/" + second.copyId).expect(204);
  await del(one, url).expect(409);
  await del(one, "copies/" + first.copyId).expect(204);
  await del(one, url).expect(204);
});
test("F-07/09/10 R-03 — сводка, экспорт и импорт, ошибки отдельных строк", async () => {
  const fresh = async () => {
    const a = request.agent(app.getHttpServer());
    await post(a, "auth/register", {
      ...user,
      email: randomUUID() + "@example.com",
    }).expect(201);
    return a;
  };
  const a = await fresh(),
    b = await fresh();
  for (const [i, status] of ["WANT", "READING", "READ"].entries()) {
    const e = (
      await post(a, "user-books", {
        title: '=Книга, "том" ' + i,
        authors: ["Автор"],
        status,
      }).expect(201)
    ).body;
    for (let n = 0; n < i; n++)
      await post(a, "user-books/" + e.id + "/copies", {
        location: "Полка",
        condition: "GOOD",
      }).expect(201);
  }
  const csv = (await a.get("/api/catalog/export.csv").expect(200)).text;
  const rows = parse(csv, { bom: true });
  assert.equal(rows.length, 5);
  const result = await b
    .post("/api/catalog/import")
    .set("x-polka", "1")
    .type("text/csv")
    .send(csv)
    .expect(200);
  assert.equal(result.body.accepted, 4);
  const stats = (await b.get("/api/catalog/summary")).body;
  assert.deepEqual(
    [stats.total, stats.copies, stats.WANT, stats.READING, stats.READ],
    [3, 3, 1, 1, 1],
  );
  assert.equal(
    (await b.get("/api/catalog").query({ order: "title" })).body.items[0].title,
    '=Книга, "том" 0',
  );
  const c = await fresh();
  rows[2][8] = "BAD";
  const bad = (
    await c
      .post("/api/catalog/import")
      .set("x-polka", "1")
      .type("text/csv")
      .send(stringify(rows.slice(0, 3)))
      .expect(200)
  ).body;
  assert.equal(bad.accepted, 1);
  assert.equal(bad.errors[0].line, 3);
  assert.equal(bad.errors[0].field, "reading_status");
});
