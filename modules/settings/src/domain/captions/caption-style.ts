import { z } from "zod/mini";

export const CAPTION_SIZES = ["small", "normal", "large", "largest"] as const;

export const CAPTION_BACKGROUNDS = ["none", "light", "medium", "strong", "full"] as const;

const shareSchema = z.number().check(z.gte(0), z.lte(1));

const captionPlaceSchema = z.object({ x: shareSchema, y: shareSchema });

export const captionStyleSchema = z.object({
  size: z.enum(CAPTION_SIZES),
  background: z.enum(CAPTION_BACKGROUNDS),
  place: z.optional(captionPlaceSchema),
});

export type CaptionPlace = z.output<typeof captionPlaceSchema>;

export type CaptionStyle = z.output<typeof captionStyleSchema>;

export const DEFAULT_CAPTION_STYLE: CaptionStyle = { size: "normal", background: "strong" };
