import { z } from "zod/mini";

export const dotPlaceSchema = z.object({
  side: z.enum(["left", "right"]),
  height: z.number().check(z.gte(0), z.lte(1)),
});

export type DotPlace = z.output<typeof dotPlaceSchema>;

export const DEFAULT_DOT_PLACE: DotPlace = { side: "right", height: 0.42 };
