import { z } from "zod/mini";
import { SECTIONS } from "../options/section-model";
import { settingsChangeSchema } from "../settings/settings-change";
import { siteRuleSchema } from "../settings/site-rule";

const OPTIONS_PAGE = "/options.html";

const { origin } = siteRuleSchema.shape;

const openOptionsSchema = z
  .object({
    type: z.literal("lambe/open-options"),
    section: z.optional(z.enum(SECTIONS)),
    origin: z.optional(origin),
  })
  .check(
    z.refine((message) => message.origin === undefined || message.section === "sites", {
      message: "Only the sites section takes an origin.",
    }),
  );

export const workerMessageSchema = z.discriminatedUnion("type", [
  openOptionsSchema,
  z.object({ type: z.literal("lambe/auto-translate"), origin }),
  z.object({ type: z.literal("lambe/installed-models") }),
  z.object({ type: z.literal("lambe/load-panels") }),
  z.object({ type: z.literal("lambe/save-setting"), change: settingsChangeSchema }),
  z.object({ type: z.literal("lambe/shortcut") }),
  z.object({ type: z.literal("lambe/warm-up") }),
]);

export type WorkerMessage = z.infer<typeof workerMessageSchema>;

export type OpenOptionsMessage = z.infer<typeof openOptionsSchema>;

export function optionsPathOf(message: Pick<OpenOptionsMessage, "section" | "origin">): string {
  if (message.section === undefined) return OPTIONS_PAGE;

  const query = message.origin === undefined ? "" : `?origin=${encodeURIComponent(message.origin)}`;

  return `${OPTIONS_PAGE}#${message.section}${query}`;
}
