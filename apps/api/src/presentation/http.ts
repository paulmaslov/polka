import {
  Controller,
  Body,
  Get,
  Post,
  Patch,
  Delete,
  Query,
  Param,
  Req,
  Res,
  ParseUUIDPipe,
  HttpCode,
  UseGuards,
  Injectable,
  CanActivate,
  ExecutionContext,
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  createParamDecorator,
} from "@nestjs/common";
import { Request, Response } from "express";
import { JwtService } from "@nestjs/jwt";
import { ZodError } from "zod";
import {
  changes,
  copy,
  credentials,
  draft,
  search,
  state,
  User,
} from "../../../../contracts/catalog";
import { Books, Copies, Lookup } from "../application/services";
import { Exchange } from "../application/exchange";
import { Identity } from "../application/auth";
import { Problem } from "../domain/library";

const cookieName = "polka_session";
const cookie = {
  httpOnly: true,
  secure: process.env.COOKIE_SECURE === "true",
  sameSite: "lax" as const,
  path: "/",
};
const uid = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest().owner as string,
);
@Injectable()
export class Session implements CanActivate {
  constructor(private jwt: JwtService) {}
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    try {
      req.owner = this.jwt.verify(req.cookies[cookieName], {
        algorithms: ["HS256"],
      }).sub;
    } catch {
      throw new Problem("Войдите в библиотеку", 401);
    }
    return Boolean(req.owner);
  }
}
@Catch()
export class Errors implements ExceptionFilter {
  catch(e: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (e instanceof Problem)
      return res
        .status(e.status)
        .json({ message: e.message, entryId: e.entryId });
    if (e instanceof ZodError)
      return res
        .status(422)
        .json({
          message: "Проверьте заполнение полей",
          fields: e.issues.map((i) => i.path.join(".")),
        });
    if (e instanceof HttpException)
      return res
        .status(e.getStatus())
        .json({ message: "Проверьте параметры запроса" });
    if (e?.code === "23505")
      return res
        .status(409)
        .json({
          message:
            e.constraint === "users_email_key"
              ? "Почта уже зарегистрирована"
              : "Такой инвентарный номер уже занят",
        });
    console.error("Ошибка обработки запроса", e?.code ?? e?.name);
    res
      .status(500)
      .json({ message: "Не удалось выполнить операцию. Попробуйте ещё раз." });
  }
}
@Controller("auth")
export class AuthApi {
  constructor(
    private identity: Identity,
    private jwt: JwtService,
  ) {}
  private issue(res: Response, user: User) {
    res.cookie(
      cookieName,
      this.jwt.sign({ sub: user.id }, { expiresIn: "7d" }),
      { ...cookie, maxAge: 604800000 },
    );
    return user;
  }
  @Post("register") async register(
    @Body() data: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { email, password } = credentials.parse(data);
    return this.issue(res, await this.identity.register(email, password));
  }
  @Post("login") async login(
    @Body() data: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { email, password } = credentials.parse(data);
    return this.issue(res, await this.identity.login(email, password));
  }
  @Post("demo") async demo(@Res({ passthrough: true }) res: Response) {
    return this.issue(res, await this.identity.demo());
  }
  @Post("logout") @HttpCode(204) logout(
    @Res({ passthrough: true }) res: Response,
  ) {
    res.clearCookie(cookieName, cookie);
  }
  @Get("me") async me(@Req() req: Request) {
    let id: string | undefined;
    try {
      id = this.jwt.verify(req.cookies[cookieName], {
        algorithms: ["HS256"],
      }).sub;
    } catch {}
    return {
      user: id ? ((await this.identity.current(id)) ?? null) : null,
      demo: process.env.DEMO_ENABLED === "true",
    };
  }
}
@Controller()
@UseGuards(Session)
export class Api {
  constructor(
    private books: Books,
    private copies: Copies,
    private lookup: Lookup,
    private exchange: Exchange,
  ) {}
  @Get("books/lookup") find(@uid() owner: string, @Query("isbn") isbn: string) {
    return this.lookup.find(owner, typeof isbn === "string" ? isbn : "");
  }
  @Get("catalog") list(@uid() owner: string, @Query() q: unknown) {
    return this.books.search(owner, search.parse(q));
  }
  @Get("catalog/summary") summary(@uid() owner: string) {
    return this.books.summary(owner);
  }
  @Post("user-books") add(@uid() owner: string, @Body() data: unknown) {
    return this.books.create(owner, draft.parse(data));
  }
  @Get("user-books/:id") get(
    @uid() owner: string,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.books.one(owner, id);
  }
  @Patch("user-books/:id") edit(
    @uid() owner: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() data: unknown,
  ) {
    return this.books.revise(owner, id, changes.parse(data));
  }
  @Patch("user-books/:id/status") mark(
    @uid() owner: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() data: unknown,
  ) {
    return this.books.mark(owner, id, state.parse(data));
  }
  @Delete("user-books/:id") @HttpCode(204) remove(
    @uid() owner: string,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.books.remove(owner, id);
  }
  @Post("user-books/:id/copies") attach(
    @uid() owner: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() data: unknown,
  ) {
    return this.copies.attach(owner, id, copy.parse(data));
  }
  @Patch("copies/:id") move(
    @uid() owner: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() data: unknown,
  ) {
    return this.copies.update(owner, id, copy.parse(data));
  }
  @Delete("copies/:id") @HttpCode(204) drop(
    @uid() owner: string,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.copies.drop(owner, id);
  }
  @Get("catalog/export.csv") async download(
    @uid() owner: string,
    @Query() q: unknown,
    @Res() res: Response,
  ) {
    const csv = await this.exchange.export(owner, search.parse(q));
    res.setHeader("Content-Disposition", 'attachment; filename="polka.csv"');
    res.type("text/csv").send(csv);
  }
  @Post("catalog/import") @HttpCode(200) load(
    @uid() owner: string,
    @Body() body: unknown,
  ) {
    if (typeof body !== "string")
      throw new Problem("Выберите CSV в кодировке UTF-8");
    return this.exchange.load(owner, body);
  }
}
