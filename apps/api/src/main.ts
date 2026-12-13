import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import cookieParser from "cookie-parser";
import express, { Request, Response, NextFunction } from "express";
import { Source, Store, Accounts } from "./application/ports";
import { Identity } from "./application/auth";
import { Books, Copies, Lookup } from "./application/services";
import { Exchange } from "./application/exchange";
import { OpenLibrary } from "./infrastructure/open-library";
import { PgAccounts, PgStore, connect } from "./infrastructure/database";
import { Api, AuthApi, Errors, Session } from "./presentation/http";

export async function createApp(source: Source = new OpenLibrary()) {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32)
    throw Error("JWT_SECRET должен содержать не менее 32 символов");
  const db = connect();
  @Module({
    imports: [JwtModule.register({ secret })],
    controllers: [AuthApi, Api],
    providers: [
      Session,
      { provide: Source, useValue: source },
      { provide: Store, useValue: new PgStore(db) },
      { provide: Accounts, useValue: new PgAccounts(db) },
      {
        provide: Identity,
        inject: [Accounts, Store],
        useFactory: (a: Accounts, s: Store) => new Identity(a, s),
      },
      {
        provide: Lookup,
        inject: [Store, Source],
        useFactory: (s: Store, src: Source) => new Lookup(s, src),
      },
      ...[Books, Copies, Exchange].map((provide) => ({
        provide,
        inject: [Store],
        useFactory: (s: Store) => new provide(s),
      })),
    ],
  })
  class AppModule {}
  const app = await NestFactory.create(AppModule, {
    logger: ["warn", "error"],
  });
  app.setGlobalPrefix("api");
  app.useGlobalFilters(new Errors());
  app.use(cookieParser());
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "GET" && req.header("x-polka") !== "1")
      return res.status(403).json({ message: "Запрос отклонён" });
    next();
  });
  app.use(express.text({ type: "text/csv", limit: "5mb" }));
  return app;
}
if (require.main === module)
  createApp().then((app) =>
    app.listen(
      Number(process.env.PORT ?? 4210),
      process.env.HOST_API ?? "127.0.0.1",
    ),
  );
