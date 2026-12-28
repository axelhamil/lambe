import { z } from "zod/mini";

export const tabMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("lambe/toggle") }),
  z.object({ type: z.literal("lambe/translate-selection"), text: z.optional(z.string()) }),
]);

export type TabMessage = z.infer<typeof tabMessageSchema>;
