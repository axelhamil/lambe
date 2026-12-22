import { z } from "zod";

export const CAPTION_SIZES = ["small", "normal", "large", "largest"] as const;

export const CAPTION_BACKGROUNDS = ["none", "light", "medium", "strong", "full"] as const;

const shareSchema = z.number().min(0).max(1);

const captionPlaceSchema = z.object({ x: shareSchema, y: shareSchema });

export const captionStyleSchema = z.object({
  size: z.enum(CAPTION_SIZES),
  background: z.enum(CAPTION_BACKGROUNDS),
  place: captionPlaceSchema.optional(),
});

export type CaptionPlace = z.output<typeof captionPlaceSchema>;

export type CaptionStyle = z.output<typeof captionStyleSchema>;

export const DEFAULT_CAPTION_STYLE: CaptionStyle = { size: "normal", background: "strong" };
