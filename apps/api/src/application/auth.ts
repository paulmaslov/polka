import { randomBytes, timingSafeEqual, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { Accounts, Store } from "./ports";
import { Problem } from "../domain/library";
import { examples } from "./demo";
const hash = promisify(scrypt);
export class Identity {
  constructor(
    private accounts: Accounts,
    private store: Store,
  ) {}
  async register(email: string, password: string) {
    const salt = randomBytes(16).toString("hex");
    const key = (await hash(password, salt, 64)) as Buffer;
    return this.accounts.signup(email, salt + ":" + key.toString("hex"));
  }
  async login(email: string, password: string) {
    const user = await this.accounts.byEmail(email);
    const [salt, digest] = user?.password_hash?.split(":") ?? ["unknown", ""];
    const key = (await hash(password, salt, 64)) as Buffer;
    if (!user || !digest || !timingSafeEqual(Buffer.from(digest, "hex"), key))
      throw new Problem("Неверная почта или пароль", 401);
    return { id: user.id, email: user.email };
  }
  async demo() {
    if (process.env.DEMO_ENABLED !== "true")
      throw new Problem("Демонстрация отключена", 403);
    const user = await this.accounts.signup(null, null);
    await examples(this.store, user.id);
    return user;
  }
  current(id: string) {
    return this.accounts.current(id);
  }
}
