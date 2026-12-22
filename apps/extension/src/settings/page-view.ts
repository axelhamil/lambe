import { z } from "zod/mini";

export const pageViewSchema = z.enum(["translation", "bilingual"]);

export type PageView = z.output<typeof pageViewSchema>;

export const DEFAULT_PAGE_VIEW: PageView = "translation";
