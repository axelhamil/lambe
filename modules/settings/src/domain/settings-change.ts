import { z } from "zod/mini";
import { startChannelSchema, withChannel, withoutChannel } from "./captions/caption-start";
import { captionStyleSchema } from "./captions/caption-style";
import { type GlossaryEntry, withoutTerm, withTerm } from "./glossary/glossary";
import { withRecentTarget } from "./languages/recent-targets";
import { dotPlaceSchema } from "./pages/dot-place";
import { pageViewSchema } from "./pages/page-view";
import type { PassageKey } from "./pages/passage-key";
import type { ProviderSettings, Settings } from "./settings";
import { changeSiteRule, siteRuleSchema } from "./sites/site-rule";

const { origin, autoTranslate, hideBubble } = siteRuleSchema.shape;

const { size, background, place } = captionStyleSchema.shape;

export const pageChangeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("dot-place"), dotPlace: dotPlaceSchema }),
  z.object({ kind: z.literal("page-view"), pageView: pageViewSchema }),
  z.object({ kind: z.literal("model"), model: z.string() }),
  z.object({ kind: z.literal("recent-target"), language: z.string() }),
  z.object({
    kind: z.literal("site-rule"),
    origin,
    rule: z.partial(z.object({ autoTranslate, hideBubble })),
  }),
  z.object({
    kind: z.literal("caption-style"),
    style: z.partial(z.object({ size, background })),
  }),
  z.object({ kind: z.literal("caption-place"), place }),
  z.object({ kind: z.literal("start-always"), on: z.boolean() }),
  z.object({ kind: z.literal("start-channel"), channel: startChannelSchema, on: z.boolean() }),
]);

export type PageChange = z.infer<typeof pageChangeSchema>;

type OptionsChange =
  | { kind: "target"; target: string }
  | { kind: "passage-key"; passageKey: PassageKey }
  | { kind: "prompt"; prompt: string }
  | { kind: "glossary-add"; entry: GlossaryEntry }
  | { kind: "glossary-remove"; entry: GlossaryEntry }
  | { kind: "dot-everywhere"; on: boolean }
  | { kind: "youtube"; on: boolean }
  | { kind: "provider"; provider: Pick<ProviderSettings, "kind" | "baseUrl" | "model"> }
  | { kind: "consent-given"; at: number }
  | { kind: "consent-withdrawn" };

export type SettingsChange = PageChange | OptionsChange;

export function withChange(settings: Settings, change: SettingsChange): Settings {
  const { provider, recentTargets, sites, glossary, captionStyle, captionStart } = settings;

  switch (change.kind) {
    case "dot-place":
      return { ...settings, dotPlace: change.dotPlace };
    case "page-view":
      return { ...settings, pageView: change.pageView };
    case "model":
      return { ...settings, provider: { ...provider, model: change.model } };
    case "recent-target":
      return { ...settings, recentTargets: withRecentTarget(recentTargets, change.language) };
    case "site-rule":
      return { ...settings, sites: changeSiteRule(sites, change.origin, change.rule) };
    case "caption-style":
      return { ...settings, captionStyle: { ...captionStyle, ...change.style } };
    case "caption-place":
      return { ...settings, captionStyle: { ...captionStyle, place: change.place } };
    case "start-always":
      return { ...settings, captionStart: { ...captionStart, always: change.on } };
    case "start-channel":
      return {
        ...settings,
        captionStart: change.on
          ? withChannel(captionStart, change.channel)
          : withoutChannel(captionStart, change.channel.id),
      };
    case "target":
      return { ...settings, target: change.target };
    case "passage-key":
      return { ...settings, passageKey: change.passageKey };
    case "prompt":
      return { ...settings, prompt: change.prompt };
    case "glossary-add":
      return { ...settings, glossary: withTerm(glossary, change.entry) };
    case "glossary-remove":
      return { ...settings, glossary: withoutTerm(glossary, change.entry) };
    case "dot-everywhere":
      return { ...settings, bubbleEverywhere: change.on };
    case "youtube":
      return { ...settings, youtube: change.on };
    case "provider":
      return { ...settings, provider: { ...provider, ...change.provider } };
    case "consent-given":
      return { ...settings, consentAt: change.at };
    case "consent-withdrawn":
      return { ...settings, consentAt: undefined };
  }
}
