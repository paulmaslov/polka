import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, appendFileSync } from "node:fs";
const f = ".env";
const old = existsSync(f) ? readFileSync(f, "utf8") : "";
const settings = {
  JWT_SECRET: randomBytes(42).toString("hex"),
  DB_PASSWORD: randomBytes(24).toString("hex"),
  DEMO_ENABLED: "true",
};
for (const [k, v] of Object.entries(settings)) {
  if (!old.split("\n").some((line) => line.startsWith(k + "=")))
    appendFileSync(f, "\n" + k + "=" + v + "\n", { mode: 0o600 });
}
console.log("Локальные настройки готовы.");
