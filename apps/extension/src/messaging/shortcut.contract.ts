import { z } from "zod";

export const shortcutMessageSchema = z.object({ type: z.literal("lambe/shortcut") });

export const shortcutReplySchema = z.string();

export type ShortcutMessage = z.infer<typeof shortcutMessageSchema>;

export const SHORTCUT_MESSAGE: ShortcutMessage = { type: "lambe/shortcut" };
