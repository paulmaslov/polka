import { test, expect } from "@playwright/test";
test("Каталог, фильтры, формы и сохранение", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 940 });
  await page.goto("/");
  await expect(page.locator("article")).toHaveCount(12);
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.locator("article img").count()).toBe(12);
  await page.screenshot({ path: "test-results/library.png" });
  await page.getByLabel("Статус книги «Дюна»").selectOption("READ");
  await expect(page.getByRole("status")).toContainText("изменён");
  await page.getByRole("button", { name: "Список", exact: true }).click();
  await page.getByLabel("Поиск", { exact: true }).fill("лем");
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByRole("button", { name: "Очистить поиск" }).click();
  await page.getByRole("button", { name: "Фильтры" }).click();
  await page.getByLabel("Место хранения").selectOption("Кабинет");
  await page.getByRole("button", { name: "Применить" }).click();
  await expect(page.locator("article")).toHaveCount(3);
  await page.getByText("Сбросить", { exact: true }).click();
  await page
    .getByRole("button", { name: "Добавить книгу", exact: true })
    .click();
  await page.getByLabel("Название", { exact: true }).fill("Проверка каталога");
  await page.getByLabel("Автор", { exact: true }).fill("Тестовый автор");
  await page.getByRole("button", { name: "Добавить в библиотеку" }).click();
  await page.getByRole("button", { name: "Добавить экземпляр" }).click();
  await page.getByLabel("Место хранения").fill("Балкон");
  await page.getByRole("button", { name: "Сохранить экземпляр" }).click();
  await expect(page.getByRole("dialog")).toContainText("Балкон");
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.locator("article")).toHaveCount(13);
  await page.getByRole("button", { name: "Сетка", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("aside")).not.toBeVisible();
  await page.screenshot({ path: "test-results/phone.png" });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(390);
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: "Балкон" }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await page.locator("article .book").click();
  await expect(page.getByRole("dialog")).toContainText("Балкон");
  await page.keyboard.press("Escape");
  expect(errors).toEqual([]);
});
