import { describe, expect, mock, test } from "bun:test";
import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { BatchTranslateOptions } from "@lambe/translation/application/ports/batch-translator";
import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import {
  type ProviderError,
  providerError,
  requestCancelled,
} from "@lambe/translation/domain/contract/provider-error";
import type { SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { SelectionView } from "./domain/selection-translation/selection-view";
import { createSelection } from "./selection.module";

const language = (code: string): LanguageCode => LanguageCode.create(code).getValue();

const brief: PageBrief = {
  kind: "page",
  host: "github.com",
  url: "https://github.com/about-forks",
  title: "About forks",
  description: "",
  headings: [],
  sourceLanguage: Option.some(language("en-US")),
};

type Reply = Promise<Result<SegmentOutcome[], ProviderError>>;

type Translate = (request: BatchRequest, options?: BatchTranslateOptions) => Reply;

const french: Translate = async ({ segments }) =>
  Result.ok(
    segments.map(({ id, markup }) => ({
      id,
      status: "translated",
      markup: `fr ${markup}`,
      fromCache: false,
    })),
  );

function setup(
  text: string,
  options: {
    translate?: Translate;
    detect?: (text: string) => string | undefined;
    typedIn?: string;
  } = {},
) {
  const views: SelectionView[] = [];
  const translate = mock(options.translate ?? french);
  const {
    translate: translateChosen,
    retry,
    cancel,
  } = createSelection({
    translator: { translate },
    capacity: { concurrency: () => Option.some(1) },
    detector: {
      detect: async (input) => Option.fromNullable(options.detect?.(input)).map(language),
    },
    pause: async () => undefined,
  });
  const selection = {
    start: () =>
      translateChosen.execute(
        {
          text,
          brief,
          target: language("fr"),
          typedIn: options.typedIn === undefined ? undefined : language(options.typedIn),
          maxConcurrency: 1,
          maxSegmentsPerRequest: 8,
        },
        (view) => views.push(view),
      ),
    retry: () => retry.execute(),
    cancel: () => cancel.execute(),
  };

  return { selection, translate, views, last: () => views.at(-1) };
}

describe("translating a selection", () => {
  test("paragraphs_are_translated_together_and_keep_their_line_breaks", async () => {
    const { selection, translate, last } = setup(" Forks share code.\n\n  Branches live & grow.\n");

    await selection.start();

    expect(last()).toEqual({
      kind: "translated",
      text: " fr Forks share code.\n\n  fr Branches live & grow.\n",
      untranslated: 0,
    });
    expect(translate.mock.calls.map(([{ segments }]) => segments)).toEqual([
      [
        { id: "0", markup: "Forks share code." },
        { id: "1", markup: "Branches live &amp; grow." },
      ],
    ]);
  });

  test("the_request_is_the_one_of_the_page_so_that_both_share_the_cache", async () => {
    const { selection, translate } = setup("Forks share code with upstream.", {
      detect: () => "en",
    });

    await selection.start();

    const [request] = translate.mock.calls[0] ?? [];

    expect(request).toMatchObject({ brief, cachePolicy: "use" });
    expect(request?.source.map(({ value }) => value).toUndefined()).toBe("en-US");
  });

  test("a_quote_in_another_language_is_sent_with_its_own_language", async () => {
    const { selection, translate } = setup("Die Katze sitzt auf dem Dach.", {
      detect: () => "de",
    });

    await selection.start();

    expect(translate.mock.calls[0]?.[0].source.map(({ value }) => value).toUndefined()).toBe("de");
  });

  test("text_already_in_the_target_language_asks_nothing", async () => {
    const { selection, translate, last } = setup("Les fourches partagent du code.", {
      detect: () => "fr",
    });

    await selection.start();

    expect(last()).toEqual({ kind: "nothing-to-translate" });
    expect(translate).not.toHaveBeenCalled();
  });

  test("the_text_shows_while_the_model_writes_it", async () => {
    const { selection, views } = setup("Forks share code.", {
      translate: async (request, options) => {
        options?.onDraft?.({ id: "0", status: "written", markup: "Les fourches" });

        return french(request, options);
      },
    });

    await selection.start();

    expect(views).toEqual([
      { kind: "translating", text: "" },
      { kind: "translating", text: "Les fourches" },
      { kind: "translated", text: "fr Forks share code.", untranslated: 0 },
    ]);
  });

  test("a_failure_is_reported_and_a_new_start_works", async () => {
    let allowed = false;
    const unauthorized = providerError("PROVIDER_UNAUTHORIZED", "No key.");
    const { selection, last } = setup("Forks share code.", {
      translate: async (request) => (allowed ? french(request) : Result.fail(unauthorized)),
    });

    await selection.start();
    const failed = last();
    allowed = true;
    await selection.retry();

    expect(failed).toEqual({ kind: "error", error: unauthorized });
    expect(last()).toMatchObject({ kind: "translated" });
  });

  test("a_paragraph_the_model_cannot_translate_stays_original_and_is_counted", async () => {
    const { selection, last } = setup("Forks share code.\nBranches live inside.", {
      translate: async ({ segments }) =>
        Result.ok(
          segments.map(({ id, markup }) =>
            id === "0"
              ? { id, status: "failed", code: "PLACEHOLDER_LOST" }
              : { id, status: "translated", markup: `fr ${markup}`, fromCache: false },
          ),
        ),
    });

    await selection.start();

    expect(last()).toEqual({
      kind: "translated",
      text: "Forks share code.\nfr Branches live inside.",
      untranslated: 1,
    });
  });

  test("a_cancelled_selection_stops_its_request_and_says_nothing_more", async () => {
    let stopped = false;
    const { selection, views } = setup("Forks share code.", {
      translate: (_request, options) =>
        new Promise((resolve) => {
          options?.signal?.addEventListener("abort", () => {
            stopped = true;
            resolve(Result.fail(requestCancelled()));
          });
        }),
    });
    const running = selection.start();

    await new Promise((resolve) => setTimeout(resolve));
    selection.cancel();
    await running;

    expect({ stopped, views }).toEqual({
      stopped: true,
      views: [{ kind: "translating", text: "" }],
    });
  });

  test("typed_text_goes_with_its_own_language_and_without_its_code_links_and_mentions", async () => {
    const { selection, translate, last } = setup("- @bob, run `npm test`\n```\nnpm ci\n```", {
      typedIn: "de",
    });

    await selection.start();

    const [request] = translate.mock.calls[0] ?? [];

    expect(request?.segments).toEqual([{ id: "0", markup: "<x0/>, run <x1/>" }]);
    expect(request?.source.map(({ value }) => value).toUndefined()).toBe("de");
    expect(last()).toEqual({
      kind: "translated",
      text: "- fr @bob, run `npm test`\n```\nnpm ci\n```",
      untranslated: 0,
    });
  });
});
