import { z } from "zod";

export const loadPanelsMessageSchema = z.object({ type: z.literal("lambe/load-panels") });

export type LoadPanelsMessage = z.infer<typeof loadPanelsMessageSchema>;

export const LOAD_PANELS_MESSAGE: LoadPanelsMessage = { type: "lambe/load-panels" };
