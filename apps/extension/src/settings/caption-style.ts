import { z } from "zod";

export const CAPTION_SIZES = ["small", "normal", "large", "largest"] as const;

export const CAPTION_BACKGROUNDS = ["none", "light", "medium", "strong", "full"] as const;

export const captionStyleSchema = z.object({
  size: z.enum(CAPTION_SIZES),
  background: z.enum(CAPTION_BACKGROUNDS),
});

export type CaptionStyle = z.output<typeof captionStyleSchema>;

export const DEFAULT_CAPTION_STYLE: CaptionStyle = { size: "normal", background: "strong" };
