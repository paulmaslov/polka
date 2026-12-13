import { test, expect } from "@playwright/test";
test("Мобильная библиотека и тёмная тема", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("article img")).toHaveCount(12);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "test-results/mobile.png" });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.locator(".book").first().click();
  await expect(page.getByRole("dialog")).toContainText("Дюна");
  await page.screenshot({
    path: "test-results/detail.png",
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1280, height: 840 });
  await page.screenshot({ path: "test-results/dark.png" });
});
