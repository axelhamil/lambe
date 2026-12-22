import { z } from "zod";

export const warmUpMessageSchema = z.object({ type: z.literal("lambe/warm-up") });

export type WarmUpMessage = z.infer<typeof warmUpMessageSchema>;

export const WARM_UP_MESSAGE: WarmUpMessage = { type: "lambe/warm-up" };
