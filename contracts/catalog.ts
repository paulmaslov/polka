import { z } from "zod";
export const stages = {
  READING: "Читаю",
  WANT: "Хочу прочитать",
  READ: "Прочитано",
} as const;
export const conditions = {
  NEW: "Новое",
  GOOD: "Хорошее",
  WORN: "Изношенное",
  DAMAGED: "Повреждённое",
} as const;
export const stage = z.enum(["READING", "WANT", "READ"]);
export const condition = z.enum(["NEW", "GOOD", "WORN", "DAMAGED"]);
export type Status = z.infer<typeof stage>;
export type Condition = z.infer<typeof condition>;
const text = z.string().trim().min(1).max(400);
const tags = z.array(text).max(32);
const optionalText = text.nullable().optional();
export const description = z.object({
  title: text,
  authors: tags.min(1),
  publisher: optionalText,
  year: z.number().int().min(1).max(9999).nullable().optional(),
  genres: tags.default([]),
  cover: z
    .string()
    .regex(
      /^(?:\/covers\/[a-z0-9-]+\.svg|https:\/\/covers\.openlibrary\.org\/b\/(?:id|isbn)\/\d+-[SML]\.jpg)$/,
    )
    .nullable()
    .optional(),
});
export const draft = description.extend({
  isbn: z.string().max(40).nullish(),
  status: stage,
  distinct: z.boolean().default(false),
});
export const changes = description
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0);
export const state = z
  .object({ status: stage, dateRead: z.iso.date().nullish() })
  .refine((v) => !v.dateRead || v.status === "READ");
export const copy = z.object({
  condition,
  location: text,
  inventory: optionalText,
  note: z.string().max(1200).nullish(),
});
export const search = z.object({
  text: z.string().trim().max(200).default(""),
  status: stage.optional(),
  genre: text.optional(),
  location: text.optional(),
  condition: condition.optional(),
  order: z.enum(["new", "title", "author", "year"]).default("new"),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});
export const credentials = z.object({
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(8).max(160),
});
export type Query = z.infer<typeof search>;
export type Draft = z.infer<typeof draft>;
export type Change = z.infer<typeof changes>;
export type State = z.infer<typeof state>;
export type Copy = z.infer<typeof copy>;
export type Item = Copy & { copyId: string };
export type Entry = Omit<Draft, "distinct"> & {
  id: string;
  bookId: string;
  dateRead: string | null;
  copies: Item[];
};
export type Summary = {
  READING: number;
  WANT: number;
  READ: number;
  total: number;
  copies: number;
  locations: string[];
  genres: string[];
};
export type Page = { items: Entry[]; total: number; pageSize: number };
export type RowError = { line: number; field: string; reason: string };
export type Report = { accepted: number; skipped: number; errors: RowError[] };
export type User = { id: string; email: string | null };
export type Metadata = Partial<
  Pick<Draft, "title" | "authors" | "publisher" | "year" | "cover" | "genres">
> & { isbn: string };
