import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  appendFileSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { loadEnvFile } from "node:process";
import "./configure.mjs";
loadEnvFile();
const dir = ".local/data";
const flags = ["-U", "polka", "-h", "127.0.0.1", "-p", "55483"];
const password = process.env.DB_PASSWORD;
if (!password) throw Error("Заполните DB_PASSWORD в .env");
function run(bin, args) {
  const result = spawnSync(bin, args, {
    env: { ...process.env, PGPASSWORD: password },
    stdio: ["ignore", "inherit", "inherit"],
  });
  if (result.error) throw result.error;
  if (result.status) throw Error("Не удалось выполнить " + bin);
}
if (process.argv[2] === "stop") {
  run("pg_ctl", ["-D", dir, "stop"]);
} else {
  const url =
    "postgres://polka:" +
    encodeURIComponent(password) +
    "@127.0.0.1:55483/polka";
  if (process.env.DATABASE_URL && process.env.DATABASE_URL !== url)
    throw Error(
      "В .env уже указана другая база. Для неё используйте npm run db:init.",
    );
  mkdirSync(".local", { recursive: true, mode: 0o700 });
  if (!existsSync(dir + "/PG_VERSION")) {
    const filename = ".local/init-" + process.pid;
    writeFileSync(filename, password + "\n", { flag: "wx", mode: 0o600 });
    try {
      run("initdb", [
        "-D",
        dir,
        "-U",
        "polka",
        "--pwfile=" + filename,
        "-A",
        "scram-sha-256",
        "--locale=en_US.UTF-8",
        "-E",
        "UTF8",
      ]);
    } finally {
      unlinkSync(filename);
    }
  }
  if (
    spawnSync("pg_ctl", ["-D", dir, "status"], { stdio: "ignore" }).status !== 0
  )
    run("pg_ctl", [
      "-D",
      dir,
      "-l",
      ".local/postgres.log",
      "-o",
      "-h 127.0.0.1 -p 55483 -k ''",
      "start",
    ]);
  if (
    !spawnSync(
      "psql",
      [
        ...flags,
        "postgres",
        "-Atc",
        "SELECT 1 FROM pg_database WHERE datname='polka'",
      ],
      { env: { ...process.env, PGPASSWORD: password } },
    )
      .stdout?.toString()
      .trim()
  )
    run("createdb", [...flags, "polka"]);
  if (!process.env.DATABASE_URL)
    appendFileSync(".env", "\nDATABASE_URL=" + url + "\n");
  process.env.DATABASE_URL = url;
  await import("./init.mjs");
}
