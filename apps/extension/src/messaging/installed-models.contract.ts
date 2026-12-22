import { z } from "zod";

export const installedModelsMessageSchema = z.object({
  type: z.literal("lambe/installed-models"),
});

export const installedModelsReplySchema = z.object({ models: z.array(z.string()).optional() });

export type InstalledModelsMessage = z.infer<typeof installedModelsMessageSchema>;

export type InstalledModelsReply = z.infer<typeof installedModelsReplySchema>;

export const INSTALLED_MODELS_MESSAGE: InstalledModelsMessage = { type: "lambe/installed-models" };
