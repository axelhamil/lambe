import { z } from "zod";

export const tabMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("lambe/toggle") }),
  z.object({ type: z.literal("lambe/translate-selection"), text: z.string().optional() }),
]);

export type TabMessage = z.infer<typeof tabMessageSchema>;
