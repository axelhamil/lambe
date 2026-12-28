import { pageChangeSchema } from "@lambe/settings/domain/settings-change";
import { siteRuleSchema } from "@lambe/settings/domain/sites/site-rule";
import { z } from "zod/mini";
import { SECTIONS } from "../../presentation/shell/options-page/section-model";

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
  z.object({ type: z.literal("lambe/save-setting"), change: pageChangeSchema }),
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
