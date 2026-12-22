import { z } from "zod";

export const dotPlaceSchema = z.object({
  side: z.enum(["left", "right"]),
  height: z.number().min(0).max(1),
});

export type DotPlace = z.output<typeof dotPlaceSchema>;

export const DEFAULT_DOT_PLACE: DotPlace = { side: "right", height: 0.42 };
