import { z } from "zod";

export const translateSelectionMessageSchema = z.object({
  type: z.literal("lambe/translate-selection"),
  text: z.string().optional(),
});

export type TranslateSelectionMessage = z.infer<typeof translateSelectionMessageSchema>;

export function translateSelectionMessage(text?: string): TranslateSelectionMessage {
  return { type: "lambe/translate-selection", text };
}
