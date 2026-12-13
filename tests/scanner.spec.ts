import { test, expect } from "@playwright/test";
// Build a video fixture with the book's EAN-13, without requesting hardware access.
test("EAN-13 из видеопотока и ручной ввод при отказе камеры", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        if (localStorage.getItem("deny"))
          throw new DOMException("Denied", "NotAllowedError");
        const video = document.createElement("canvas");
        video.width = 640;
        video.height = 380;
        const c = video.getContext("2d")!;
        const digit = [
          "0001101",
          "0011001",
          "0010011",
          "0111101",
          "0100011",
          "0110001",
          "0101111",
          "0111011",
          "0110111",
          "0001011",
        ];
        const invert = (s: string) =>
          s.replace(/[01]/g, (b) => (b === "1" ? "0" : "1"));
        const reverse = (s: string) => s.split("").reverse().join("");
        const left = [..."780140"]
          .map((d, i) =>
            "LGGLGL"[i] === "L" ? digit[+d] : reverse(invert(digit[+d])),
          )
          .join("");
        const right = [..."328721"].map((d) => invert(digit[+d])).join("");
        const bars = "101" + left + "01010" + right + "101";
        const draw = () => {
          c.fillStyle = "white";
          c.fillRect(0, 0, 640, 380);
          c.fillStyle = "black";
          for (let i = 0; i < bars.length; i++)
            if (bars[i] === "1") c.fillRect(82 + i * 5, 60, 5, 260);
        };
        draw();
        const stream = video.captureStream(12);
        const id = setInterval(() => {
          if (stream.active) draw();
          else clearInterval(id);
        }, 80);
        return stream;
      },
    });
  });
  await page.route("**/api/books/lookup?isbn=9780140328721", (r) =>
    r.fulfill({
      json: {
        isbn: "9780140328721",
        title: "Fantastic Mr. Fox",
        authors: ["Roald Dahl"],
        year: 1988,
        publisher: "Puffin",
      },
    }),
  );
  await page.goto("/");
  await page
    .getByRole("button", { name: "Добавить книгу", exact: true })
    .click();
  await page.getByLabel("Сканировать ISBN").click();
  await expect(page.getByLabel("Название", { exact: true })).toHaveValue(
    "Fantastic Mr. Fox",
    { timeout: 12000 },
  );
  await expect(page.getByLabel("Автор", { exact: true })).toHaveValue(
    "Roald Dahl",
  );
  await expect(page.locator("#isbn")).toHaveValue("9780140328721");
  await expect(page.getByLabel("Год", { exact: true })).toHaveValue("1988");
  await expect(page.getByLabel("Издательство")).toHaveValue("Puffin");
  await page.getByRole("button", { name: "Добавить в библиотеку" }).click();
  await expect(page.getByRole("dialog")).toContainText("Fantastic Mr. Fox");
  await page.keyboard.press("Escape");
  await page.evaluate(() => localStorage.setItem("deny", "1"));
  await page
    .getByRole("button", { name: "Добавить книгу", exact: true })
    .click();
  await page.getByLabel("Сканировать ISBN").click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Камера недоступна",
  );
  await page.locator("#isbn").fill("9780140328721");
  await page.getByRole("button", { name: "Найти", exact: true }).click();
  await expect(page.getByLabel("Название", { exact: true })).toHaveValue(
    "Fantastic Mr. Fox",
  );
  await page.getByRole("button", { name: "Добавить в библиотеку" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "уже есть",
  );
  await page.getByText("Открыть запись и добавить экземпляр").click();
  await expect(page.getByLabel("Место хранения")).toBeVisible();
});
