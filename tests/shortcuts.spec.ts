import { expect, test } from "@playwright/test";

const devices = [
  { platform: "MacIntel", width: 1280, hint: "⌘ K", mod: "Meta" },
  { platform: "Win32", width: 1280, hint: "Ctrl + K", mod: "Control" },
  { platform: "Linux x86_64", width: 1280, hint: "Ctrl + K", mod: "Control" },
  { platform: "iPhone", width: 390, hint: "", mod: "Meta" },
  { platform: "MacIntel", width: 1024, hint: "", mod: "Meta" },
  { platform: "Linux armv8l", width: 900, hint: "", mod: "Control" },
];
for (const { platform, width, hint, mod } of devices) {
  test.describe(platform + " / " + width, () => {
    test.use({ viewport: { width, height: 820 }, hasTouch: !hint });
    test("Подсказка, фокус и русская раскладка", async ({ page }) => {
      await page.addInitScript(
        (p) => Object.defineProperty(navigator, "platform", { get: () => p }),
        platform,
      );
      await page.route("**/api/**", (route) => {
        const path = new URL(route.request().url()).pathname;
        const json = path.endsWith("/me")
          ? { user: { id: "local", email: null }, demo: false }
          : path.endsWith("/summary")
            ? { total: 0, copies: 0, locations: [], genres: [] }
            : { total: 0, items: [], pageSize: 24 };
        return route.fulfill({ json });
      });
      await page.goto("/");
      const input = page.getByRole("textbox", { name: "Поиск", exact: true });
      await expect(input).toBeVisible();
      const label = page.locator(".search kbd");
      if (hint) {
        await expect(input).toHaveAttribute("aria-keyshortcuts", mod + "+K");
        await expect(label).toBeVisible();
        await expect(label).toHaveText(hint, { timeout: 1500 });
        await page.keyboard.press(mod + "+k");
        await expect(input).toBeFocused();
        await input.blur();
        await page.keyboard.press(mod + "+Shift+k");
        await expect(input).not.toBeFocused();
        await page.evaluate(
          (mod) =>
            window.dispatchEvent(
              new KeyboardEvent("keydown", {
                code: "KeyK",
                key: "л",
                ctrlKey: mod === "Control",
                metaKey: mod === "Meta",
                cancelable: true,
              }),
            ),
          mod,
        );
        await expect(input).toBeFocused();
      } else {
        await expect(label).toBeHidden({ timeout: 1500 });
        await input.tap();
        await expect(input).toBeFocused();
      }
      await input.fill("книги");
      await expect(label).toBeHidden();
      await expect(
        page.getByRole("button", { name: "Очистить поиск" }),
      ).toBeVisible();
    });
  });
}
