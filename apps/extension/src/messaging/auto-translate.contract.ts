import { z } from "zod";
import { siteRuleSchema } from "../settings/site-rule";

export const autoTranslateMessageSchema = z.object({
  type: z.literal("lambe/auto-translate"),
  origin: siteRuleSchema.shape.origin,
});

export type AutoTranslateMessage = z.infer<typeof autoTranslateMessageSchema>;
