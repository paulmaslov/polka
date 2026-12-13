import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { stringify } from "csv-stringify/sync";
import { parse } from "csv-parse/sync";
test("P-01 / P-02 — 1000 изданий, 20 поисков и выгрузка", async ({ page }) => {
  const headers = { "x-polka": "1" };
  const signup = await page.request.post("/api/auth/register", {
    headers,
    data: { email: randomUUID() + "@example.com", password: randomUUID() },
  });
  expect(signup.ok()).toBe(true);
  const csv = await page.request.get("/api/catalog/export.csv");
  const header = parse(await csv.text(), { bom: true })[0];
  const rows = Array.from({ length: 1000 }, (_, i) => [
    randomUUID(),
    "Том " + (1000 + i),
    '["Автор"]',
    "",
    "",
    "",
    "[]",
    "",
    "WANT",
    "",
    randomUUID(),
    "Б-" + i,
    "GOOD",
    "Полка",
    "",
  ]);
  const result = await page.request.post("/api/catalog/import", {
    data: stringify([header, ...rows]),
    headers: { ...headers, "Content-Type": "text/csv" },
  });
  expect((await result.json()).accepted).toBe(1000);
  await page.goto("/");
  await expect(page.locator("article")).toHaveCount(24);
  const field = page.getByLabel("Поиск", { exact: true });
  const times: number[] = [];
  for (let i = 0; i < 21; i++) {
    const name = "Том " + (1000 + i);
    const start = performance.now();
    await field.fill(name);
    await page.waitForFunction(
      (t) =>
        document.querySelector(".shelf[aria-busy=false] article h3")
          ?.textContent === t &&
        document.querySelectorAll("article").length === 1,
      name,
    );
    if (i) times.push(performance.now() - start);
  }
  const p95 = times.sort((a, b) => a - b)[18];
  const start = performance.now();
  const file = await page.request.get("/api/catalog/export.csv");
  const contents = await file.text();
  const elapsed = performance.now() - start;
  expect(parse(contents, { bom: true })).toHaveLength(1001);
  console.log(
    "Поиск, 19-й из 20:",
    Math.round(p95),
    "мс. Выгрузка 1000 строк:",
    Math.round(elapsed),
    "мс.",
  );
  expect(p95).toBeLessThanOrEqual(2000);
  expect(elapsed).toBeLessThanOrEqual(5000);
});
