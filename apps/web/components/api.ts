import type { User } from "../../../contracts/catalog";
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly entryId?: string,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const csv = typeof body === "string";
  const result = await fetch("/api/" + path, {
    method,
    cache: "no-store",
    headers: {
      "X-Polka": "1",
      ...(body !== undefined
        ? { "Content-Type": csv ? "text/csv" : "application/json" }
        : {}),
    },
    body: body === undefined ? undefined : csv ? body : JSON.stringify(body),
  });
  if (result.status === 204) return undefined as T;
  const data = await result
    .json()
    .catch(() => ({ message: "Нет ответа сервера" }));
  if (!result.ok) throw new ApiError(data.message, result.status, data.entryId);
  return data;
}
export function message(e: unknown) {
  return e instanceof ApiError
    ? e.message
    : "Сервер недоступен. Повторите попытку.";
}
let session: Promise<{ user: User | null; demo: boolean }> | undefined;
export function initial() {
  session ??= api<{ user: User | null; demo: boolean }>("auth/me")
    .then(async (data) => {
      if (!data.user && data.demo && !localStorage.getItem("signedOut"))
        data.user = await api<User>("auth/demo", "POST");
      return data;
    })
    .finally(() => {
      session = undefined;
    });
  return session;
}
