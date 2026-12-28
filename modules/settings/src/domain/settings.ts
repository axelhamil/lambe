import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { webUrlOf } from "@lambe/translation/domain/web/web-url";
import { z } from "zod/mini";
import { captionStartSchema, DEFAULT_CAPTION_START } from "./captions/caption-start";
import { captionStyleSchema, DEFAULT_CAPTION_STYLE } from "./captions/caption-style";
import { glossarySchema } from "./glossary/glossary";
import { MODE_MODEL } from "./models/translation-mode";
import { DEFAULT_DOT_PLACE, dotPlaceSchema } from "./pages/dot-place";
import { DEFAULT_PAGE_VIEW, pageViewSchema } from "./pages/page-view";
import { DEFAULT_PASSAGE_KEY, passageKeySchema } from "./pages/passage-key";
import { siteRuleSchema } from "./sites/site-rule";

export const SETTINGS_VERSION = 1;

export const RECENT_TARGETS_LIMIT = 24;

const positiveInt = z.int().check(z.positive());

const baseUrlSchema = z
  .url()
  .check(
    z.refine(
      (value) => webUrlOf(value).isSome(),
      "Provider base URL must start with http:// or https://.",
    ),
  );

const targetSchema = z.string().check(
  z.refine((value) => LanguageCode.create(value).isSuccess, {
    message: "Target must be a BCP 47 language code such as fr or pt-BR.",
  }),
);

export const providerSettingsSchema = z.object({
  kind: z.enum(["ollama", "openai-compatible"]),
  baseUrl: baseUrlSchema,
  model: z.string().check(z.minLength(1)),
  concurrency: positiveInt,
  timeoutMs: positiveInt,
});

export const settingsSchema = z.object({
  version: z.literal(SETTINGS_VERSION),
  consentAt: z.optional(z.number()),
  provider: providerSettingsSchema,
  target: targetSchema,
  recentTargets: z._default(z.array(targetSchema).check(z.maxLength(RECENT_TARGETS_LIMIT)), []),
  bubbleEverywhere: z.boolean(),
  dotPlace: z._default(dotPlaceSchema, DEFAULT_DOT_PLACE),
  passageKey: z._default(passageKeySchema, DEFAULT_PASSAGE_KEY),
  pageView: z._default(pageViewSchema, DEFAULT_PAGE_VIEW),
  youtube: z.boolean(),
  captionStyle: z._default(captionStyleSchema, DEFAULT_CAPTION_STYLE),
  captionStart: z._default(captionStartSchema, DEFAULT_CAPTION_START),
  sites: z.array(siteRuleSchema),
  prompt: z.string(),
  glossary: z._default(glossarySchema, []),
  debug: z.boolean(),
});

export type Settings = z.output<typeof settingsSchema>;

export type ProviderSettings = z.output<typeof providerSettingsSchema>;

const ENGLISH = "en";

function uiTarget(uiLanguage: string): string {
  const primary = uiLanguage.split(/[-_]/)[0] ?? "";

  return LanguageCode.create(primary).match({
    ok: (code) => code.value,
    fail: () => ENGLISH,
  });
}

export function defaultSettings(uiLanguage: string): Settings {
  return {
    version: SETTINGS_VERSION,
    consentAt: undefined,
    provider: {
      kind: "ollama",
      baseUrl: "http://localhost:11434",
      model: MODE_MODEL.quality,
      concurrency: 8,
      timeoutMs: 120000,
    },
    target: uiTarget(uiLanguage),
    recentTargets: [],
    bubbleEverywhere: true,
    dotPlace: DEFAULT_DOT_PLACE,
    passageKey: DEFAULT_PASSAGE_KEY,
    pageView: DEFAULT_PAGE_VIEW,
    youtube: true,
    captionStyle: DEFAULT_CAPTION_STYLE,
    captionStart: DEFAULT_CAPTION_START,
    sites: [],
    prompt: "",
    glossary: [],
    debug: false,
  };
}
