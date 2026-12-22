import { z } from "zod/mini";

export const PASSAGE_KEYS = ["off", "control", "shift", "alt"] as const;

export const passageKeySchema = z.enum(PASSAGE_KEYS);

export type PassageKey = z.output<typeof passageKeySchema>;

export const DEFAULT_PASSAGE_KEY: PassageKey = "off";
