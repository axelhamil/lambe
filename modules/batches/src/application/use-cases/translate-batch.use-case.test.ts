import { describe, expect, mock, test } from "bun:test";
import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type {
  ChatOptions,
  ChatReply,
} from "@lambe/translation/application/ports/translation-provider";
import type { CachePolicy } from "@lambe/translation/domain/contract/cache-policy";
import type { ChatMessage } from "@lambe/translation/domain/contract/chat-message";
import type { CaptionBrief, PageBrief } from "@lambe/translation/domain/contract/content-brief";
import {
  type ProviderError,
  providerError,
  requestCancelled,
} from "@lambe/translation/domain/contract/provider-error";
import type {
  SegmentDraft,
  SegmentOutcome,
  SegmentRequest,
} from "@lambe/translation/domain/contract/segment";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { toMarkup } from "@lambe/translation/domain/text/markup";
import { CutStreak } from "../../domain/attempt/cut-streak";
import { cacheKey } from "../../domain/cache/cache-key";
import type { GlossaryEntry } from "../../domain/glossary/glossary";
import { encodeBatch } from "../../domain/piece/batch-format";
import { estimateTokens, maxInputTokens } from "../../domain/piece/budget";
import { DEFAULT_GUIDELINES } from "../../domain/prompt/guidelines";
import { CAPTION_PROMPT_VERSION, PROMPT_VERSION } from "../../domain/prompt/prompt-version";
import { translateGemmaPrompt } from "../../domain/prompt/translategemma-prompt";
import type { TranslateBatchInput } from "../dto/translate-batch.dto";
import { TranslateBatchUseCase } from "./translate-batch.use-case";

const CONTEXT_TOKENS = 2048;

const language = (code: string): LanguageCode => LanguageCode.create(code).getValue();

const source = Option.some(language("en"));

const target = language("fr");

const brief: PageBrief = {
  kind: "page",
  host: "github.com",
  url: "https://github.com/about-forks",
  title: "About forks",
  description: "A fork is a new repository that shares code with an upstream repository.",
  headings: ["About forks"],
  sourceLanguage: source,
};

const inputBudget = maxInputTokens(
  CONTEXT_TOKENS,
  translateGemmaPrompt.overheadTokens({ source, target, brief, guidelines: "", glossary: [] }),
);

const complete = (text: string): ChatReply => ({ text, isCut: false });

const cut = (text: string): ChatReply => ({ text, isCut: true });

const sentBatch = (messages: ChatMessage[]): string => {
  const content = messages.at(-1)?.content ?? "";

  return content.slice(content.lastIndexOf("\n\n\n") + 3);
};

const NUMBER = /^\[\d+\] /;

const echo =
  (translate: (markup: string) => string) =>
  async (messages: ChatMessage[]): Promise<Result<ChatReply, ProviderError>> =>
    Result.ok(
      complete(
        sentBatch(messages)
          .split("\n")
          .map((line) => {
            const number = NUMBER.exec(line)?.[0] ?? "";

            return `${number}${translate(line.slice(number.length))}`;
          })
          .join("\n"),
      ),
    );

const french = (markup: string): string => `fr: ${markup}`;

const cutOn =
  (word: string) =>
  async (messages: ChatMessage[]): Promise<Result<ChatReply, ProviderError>> =>
    sentBatch(messages).includes(word) ? Result.ok(cut("")) : echo(french)(messages);

const refusingLargerLimit =
  (answer: (messages: ChatMessage[]) => Promise<Result<ChatReply, ProviderError>>) =>
  async (
    messages: ChatMessage[],
    { maxOutputTokens = 0 }: ChatOptions,
  ): Promise<Result<ChatReply, ProviderError>> =>
    maxOutputTokens > CONTEXT_TOKENS / 2
      ? Result.fail(providerError("PROVIDER_BAD_RESPONSE", "The provider answered with HTTP 400."))
      : answer(messages);

const seg = (markup: string): string => `[1] ${markup}`;

const sentences = (count: number): string =>
  Array.from({ length: count }, (_, index) => `Sentence ${index + 1} talks about forks.`).join(" ");

function setup(
  options: {
    cached?: Map<string, string>;
    maxSegmentsPerBatch?: number;
    guidelines?: string;
    glossary?: GlossaryEntry[];
  } = {},
) {
  const provider = {
    id: "ollama",
    model: "translategemma:12b",
    chat: mock((messages: ChatMessage[], _options: ChatOptions) => echo(french)(messages)),
  };
  const store = new Map(options.cached);
  const cache = {
    getMany: mock(async (keys: string[]) => {
      const found = new Map<string, string>();

      for (const key of keys) {
        const value = store.get(key);

        if (value !== undefined) found.set(key, value);
      }

      return found;
    }),
    setMany: mock(async (entries: Map<string, string>) => {
      for (const [key, value] of entries) store.set(key, value);
    }),
  };
  const hasher = { sha256Hex: mock(async (input: string) => `sha(${input})`) };
  const translateBatch = new TranslateBatchUseCase({
    provider,
    cache,
    hasher,
    prompt: translateGemmaPrompt,
    cuts: new CutStreak(),
    contextTokens: CONTEXT_TOKENS,
    maxSegmentsPerBatch: options.maxSegmentsPerBatch ?? 8,
    guidelines: options.guidelines ?? "",
    glossary: options.glossary ?? [],
  });

  const written = (): Map<string, string> =>
    new Map(cache.setMany.mock.calls.flatMap(([entries]) => [...entries]));

  const batchesSent = (): string[] =>
    provider.chat.mock.calls.map(([messages]) => sentBatch(messages));

  return { provider, cache, translateBatch, written, batchesSent };
}

const keyOf = (markup: string): string =>
  `sha(${cacheKey({
    sourceMarkup: markup,
    source,
    target,
    scope: brief.host,
    providerId: "ollama",
    model: "translategemma:12b",
    promptVersion: PROMPT_VERSION,
  })})`;

const request = (
  segments: SegmentRequest[],
  cachePolicy: CachePolicy = "use",
): TranslateBatchInput => ({
  segments,
  source: "en",
  target: "fr",
  brief: { ...brief, sourceLanguage: "en" },
  cachePolicy,
});

const RUN = "Run <x1/> now.";

const streaming =
  (deltas: string[], onDelta: () => void = () => {}) =>
  async (
    _messages: ChatMessage[],
    options: ChatOptions,
  ): Promise<Result<ChatReply, ProviderError>> => {
    for (const delta of deltas) {
      options.onText?.(delta);
      onDelta();
    }

    return Result.ok(complete(deltas.join("")));
  };

const emitted = () => mock((_outcome: SegmentOutcome) => {});

const LONG_TEXT =
  "Forks share code with upstream and keep their own history, so that anyone can try a change without asking the people who own the project.";

function drafted() {
  const onDraft = mock((_draft: SegmentDraft) => {});
  const drafts = (): (string | undefined)[] =>
    onDraft.mock.calls.map(([draft]) => (draft.status === "written" ? draft.markup : undefined));

  return { onDraft, drafts };
}

describe("TranslateBatchUseCase", () => {
  test("cache_hit_returns_cached_markup_and_makes_no_provider_call", async () => {
    const { provider, translateBatch, written } = setup({
      cached: new Map([[keyOf(RUN), "Lancez <x1/> maintenant."]]),
    });

    const result = await translateBatch.execute(request([{ id: "a", markup: RUN }]));

    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: "Lancez <x1/> maintenant.", fromCache: true },
    ]);
    expect(provider.chat).not.toHaveBeenCalled();
    expect(written().size).toBe(0);
  });

  test("cache_miss_translates_validates_and_stores", async () => {
    const { translateBatch, written } = setup();

    const result = await translateBatch.execute(request([{ id: "a", markup: RUN }]));

    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: `fr: ${RUN}`, fromCache: false },
    ]);
    expect(written()).toEqual(new Map([[keyOf(RUN), `fr: ${RUN}`]]));
  });

  test("refresh_policy_ignores_cached_value_and_overwrites_it", async () => {
    const { provider, translateBatch, written } = setup({
      cached: new Map([[keyOf(RUN), "stale <x1/>"]]),
    });

    const result = await translateBatch.execute(request([{ id: "a", markup: RUN }], "refresh"));

    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: `fr: ${RUN}`, fromCache: false },
    ]);
    expect(provider.chat).toHaveBeenCalledTimes(1);
    expect(written()).toEqual(new Map([[keyOf(RUN), `fr: ${RUN}`]]));
  });

  test("invented_atom_on_plain_text_is_retried_alone_then_succeeds", async () => {
    const { provider, translateBatch, written } = setup();
    provider.chat.mockResolvedValueOnce(Result.ok(complete(seg("Bonjour <x2/>."))));
    provider.chat.mockResolvedValueOnce(Result.ok(complete(seg("Bonjour."))));

    const result = await translateBatch.execute(request([{ id: "a", markup: "Hello." }]));

    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: "Bonjour.", fromCache: false },
    ]);
    expect(provider.chat).toHaveBeenCalledTimes(2);
    expect(written()).toEqual(new Map([[keyOf("Hello."), "Bonjour."]]));
  });

  test("a_lost_link_costs_one_short_request_and_the_text_does_not_change", async () => {
    const { provider, translateBatch, written, batchesSent } = setup();
    const source = "Forks are copies. Read <g1>the docs</g1> and <g2>the guides</g2> first.";
    const merged = "Les forks sont des copies. Lisez <g1>la doc</g1> et les guides d'abord.";
    const repaired =
      "Les forks sont des copies. Lisez <g1>la doc</g1> et <g2>les guides</g2> d'abord.";
    provider.chat.mockResolvedValueOnce(Result.ok(complete(seg(merged))));
    provider.chat.mockResolvedValueOnce(Result.ok(complete(seg("Les guides"))));

    const result = await translateBatch.execute(request([{ id: "a", markup: source }]));

    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: repaired, fromCache: false },
    ]);
    expect(batchesSent()).toEqual([seg(source), seg("the guides")]);
    expect(written()).toEqual(new Map([[keyOf(source), repaired]]));
  });

  test("a_link_whose_words_are_not_found_has_its_sentence_asked_again_alone", async () => {
    const { provider, translateBatch, batchesSent } = setup();
    const source = "Forks are copies. Read <g1>the docs</g1> now. They help.";
    provider.chat.mockResolvedValueOnce(
      Result.ok(complete(seg("Les forks sont des copies. Lisez ceci maintenant. Ils aident."))),
    );
    provider.chat.mockResolvedValueOnce(Result.ok(complete(seg("La documentation"))));
    provider.chat.mockResolvedValueOnce(
      Result.ok(complete(seg("Lisez <g1>la documentation</g1> maintenant."))),
    );

    const result = await translateBatch.execute(request([{ id: "a", markup: source }]));

    expect(result.getValue()).toMatchObject([
      {
        markup:
          "Les forks sont des copies. Lisez <g1>la documentation</g1> maintenant. Ils aident.",
      },
    ]);
    expect(batchesSent().slice(1)).toEqual([seg("the docs"), seg("Read <g1>the docs</g1> now.")]);
  });

  test("the_broken_parts_of_every_segment_are_asked_together_once_all_the_text_came", async () => {
    const { provider, translateBatch, batchesSent } = setup({ maxSegmentsPerBatch: 2 });
    provider.chat.mockResolvedValueOnce(
      Result.ok(complete("[1] Lisez la doc.\n[2] Voir le guide.")),
    );
    provider.chat.mockResolvedValueOnce(Result.ok(complete(seg("Bonjour."))));
    provider.chat.mockResolvedValueOnce(Result.ok(complete("[1] la doc\n[2] le guide")));

    const result = await translateBatch.execute(
      request([
        { id: "a", markup: "Read <g1>the docs</g1>." },
        { id: "b", markup: "See <g1>the guide</g1>." },
        { id: "c", markup: "Hello." },
      ]),
    );

    expect(result.getValue()).toMatchObject([
      { markup: "Lisez <g1>la doc</g1>." },
      { markup: "Voir <g1>le guide</g1>." },
      { markup: "Bonjour." },
    ]);
    expect(batchesSent().slice(1)).toEqual([seg("Hello."), "[1] the docs\n[2] the guide"]);
  });

  test("the_text_is_shown_before_its_links_are_repaired", async () => {
    const { provider, translateBatch } = setup();
    const onOutcome = emitted();
    provider.chat.mockImplementationOnce(streaming(["[1] Lisez la doc.\n", "[2] Bonjour."]));
    provider.chat.mockResolvedValueOnce(Result.ok(complete(seg("la doc"))));

    await translateBatch.execute(
      request([
        { id: "a", markup: "Read <g1>the docs</g1>." },
        { id: "b", markup: "Hello." },
      ]),
      { onOutcome },
    );

    expect(
      onOutcome.mock.calls.flatMap(([outcome]) =>
        outcome.id === "a" && outcome.status === "translated" ? [outcome.markup] : [],
      ),
    ).toEqual(["Lisez la doc.", "Lisez <g1>la doc</g1>."]);
  });

  test("a_paragraph_sent_alone_is_shown_before_its_links_are_repaired", async () => {
    const { provider, translateBatch } = setup();
    const onOutcome = emitted();
    provider.chat.mockImplementationOnce(streaming(["[1] Lisez ", "la doc."]));
    provider.chat.mockResolvedValueOnce(Result.ok(complete(seg("la doc"))));

    await translateBatch.execute(request([{ id: "a", markup: "Read <g1>the docs</g1>." }]), {
      onOutcome,
    });

    expect(
      onOutcome.mock.calls.flatMap(([outcome]) =>
        outcome.status === "translated" ? [outcome.markup] : [],
      ),
    ).toEqual(["Lisez la doc.", "Lisez <g1>la doc</g1>."]);
  });

  test.each([
    ["J.-C.", "Récoltées avant J.-C. Les <g1>Grecs</g1> suivent."],
    ["a.C.", "Raccolte nel 800 a.C. I <g1>greci</g1> seguono."],
  ])("a_sentence_ending_with_the_era_%s_is_not_taken_for_a_missing_one", async (_, answer) => {
    const { provider, translateBatch } = setup();
    provider.chat.mockResolvedValueOnce(Result.ok(complete(seg(answer))));

    const result = await translateBatch.execute(
      request([{ id: "a", markup: "Gathered in 800 BC. The <g1>Greeks</g1> follow." }]),
    );

    expect(result.getValue()).toMatchObject([{ markup: answer }]);
    expect(provider.chat).toHaveBeenCalledTimes(1);
  });

  test("dropped_footnote_atom_is_reinserted_and_the_segment_accepted_without_a_retry", async () => {
    const { provider, translateBatch, written } = setup();
    const source = "Los Angeles is the largest city.<x4/> It is in California.";
    const repaired = "Los Angeles est la plus grande ville.<x4/> Elle est en Californie.";
    provider.chat.mockResolvedValueOnce(
      Result.ok(
        complete("[1] Los Angeles est la plus grande ville. Elle est en Californie.\n[2] Bonjour."),
      ),
    );

    const result = await translateBatch.execute(
      request([
        { id: "a", markup: source },
        { id: "b", markup: "Hello." },
      ]),
    );

    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: repaired, fromCache: false },
      { id: "b", status: "translated", markup: "Bonjour.", fromCache: false },
    ]);
    expect(provider.chat).toHaveBeenCalledTimes(1);
    expect(written()).toEqual(
      new Map([
        [keyOf(source), repaired],
        [keyOf("Hello."), "Bonjour."],
      ]),
    );
  });

  test("a_sentence_that_never_gets_its_link_keeps_its_text_and_the_loss_is_counted", async () => {
    const { provider, translateBatch, written } = setup();
    const docs = "Read <g1>the docs</g1> now.";
    provider.chat.mockResolvedValue(Result.ok(complete(seg("Lisez ceci maintenant."))));

    const result = await translateBatch.execute(request([{ id: "a", markup: docs }]));

    expect(result.getValue()).toEqual([
      {
        id: "a",
        status: "translated",
        markup: "Lisez ceci maintenant.",
        fromCache: false,
        lostGroups: 1,
      },
    ]);
    expect(provider.chat).toHaveBeenCalledTimes(3);
    expect(written()).toEqual(new Map([[keyOf(docs), "Lisez ceci maintenant."]]));
  });

  test("a_tagged_segment_without_any_answer_is_asked_sentence_by_sentence", async () => {
    const { provider, translateBatch, batchesSent } = setup();
    provider.chat.mockResolvedValueOnce(Result.ok(complete(seg("<g1></g1>"))));

    const result = await translateBatch.execute(
      request([{ id: "a", markup: "Read <g1>this</g1>. Then rest." }]),
    );

    expect(result.getValue()).toMatchObject([
      { status: "translated", markup: "fr: Read <g1>this</g1>. fr: Then rest." },
    ]);
    expect(batchesSent()[1]).toBe("[1] Read <g1>this</g1>.\n[2] Then rest.");
  });

  test("oversized_segment_is_split_translated_in_pieces_and_joined_in_order", async () => {
    const { provider, translateBatch, written, batchesSent } = setup();
    provider.chat.mockImplementation(echo((markup) => markup));
    const nodes: InlineNode[] = [
      { kind: "text", text: `${sentences(150)} See ` },
      { kind: "group", key: 1, children: [{ kind: "text", text: "the guide" }] },
      { kind: "text", text: " and run " },
      { kind: "atom", key: 1 },
      { kind: "text", text: `. ${sentences(150)}` },
    ];
    const markup = toMarkup(nodes);
    expect(markup.length).toBeGreaterThan(9000);

    const result = await translateBatch.execute(request([{ id: "a", markup }]));

    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup, fromCache: false },
    ]);
    expect(batchesSent().length).toBeGreaterThan(1);

    for (const batch of batchesSent())
      expect(estimateTokens(batch)).toBeLessThanOrEqual(inputBudget);

    expect(written()).toEqual(new Map([[keyOf(markup), markup]]));
  });

  test("word_longer_than_the_budget_is_cut_and_rejoined_without_an_inserted_space", async () => {
    const { provider, translateBatch, batchesSent } = setup();
    provider.chat.mockImplementation(echo((markup) => markup));
    const markup = `Download ${"x".repeat(4000)} now.`;

    const result = await translateBatch.execute(request([{ id: "a", markup }]));

    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup, fromCache: false },
    ]);
    expect(batchesSent().length).toBeGreaterThan(1);
  });

  test("sentences_written_without_spaces_are_separated_once_translated_in_pieces", async () => {
    const { provider, translateBatch, batchesSent } = setup();
    provider.chat.mockImplementation(echo(() => "It rains."));

    const result = await translateBatch.execute(
      request([{ id: "a", markup: "川の水が一晩中ずっと増え続けた。".repeat(300) }]),
    );
    const [outcome] = result.getValue();
    const markup = outcome?.status === "translated" ? outcome.markup : "";

    expect(batchesSent().length).toBeGreaterThan(1);
    expect(markup.split(" It").length).toBe(markup.split("It").length - 1);
  });

  test("a_full_stop_added_by_the_model_is_removed_from_new_and_from_cached_texts", async () => {
    const { provider, translateBatch, written } = setup({
      cached: new Map([[keyOf("History"), "Histoire."]]),
    });
    provider.chat.mockImplementation(echo(() => "Licence."));

    const result = await translateBatch.execute(
      request([
        { id: "a", markup: "History" },
        { id: "b", markup: "<g1>License</g1>" },
      ]),
    );

    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: "Histoire", fromCache: true },
      { id: "b", status: "translated", markup: "<g1>Licence</g1>", fromCache: false },
    ]);
    expect(written().get(keyOf("<g1>License</g1>"))).toBe("<g1>Licence</g1>");
  });

  test("a_no_break_space_at_the_edge_of_a_text_survives_the_model", async () => {
    const { provider, translateBatch } = setup();
    provider.chat.mockImplementation(echo((markup) => markup.replaceAll("\u00a0", " ")));
    const title = "<g1>An error</g1><g2>\u00a0#1288</g2>";
    const alone = "\u00a0Unread\u00a0";

    const result = await translateBatch.execute(
      request([
        { id: "a", markup: title },
        { id: "b", markup: alone },
      ]),
    );

    expect(
      result.getValue().map((outcome) => outcome.status === "translated" && outcome.markup),
    ).toEqual([title, alone]);
  });

  test("unsplittable_segment_is_failed_SEGMENT_TOO_LONG_without_provider_call", async () => {
    const { provider, translateBatch, written } = setup();
    const markup = toMarkup([
      { kind: "text", text: "See " },
      { kind: "group", key: 1, children: [{ kind: "text", text: sentences(250) }] },
    ]);

    const result = await translateBatch.execute(request([{ id: "a", markup }]));

    expect(result.getValue()).toEqual([{ id: "a", status: "failed", code: "SEGMENT_TOO_LONG" }]);
    expect(provider.chat).not.toHaveBeenCalled();
    expect(written().size).toBe(0);
  });

  test("segment_spilled_onto_a_second_line_is_retried_alone", async () => {
    const { provider, translateBatch, written, batchesSent } = setup();
    provider.chat.mockResolvedValueOnce(Result.ok(complete("[1] Lancez\nici\n[2] Bonjour.")));

    const result = await translateBatch.execute(
      request([
        { id: "a", markup: RUN },
        { id: "b", markup: "Hello." },
      ]),
    );

    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: `fr: ${RUN}`, fromCache: false },
      { id: "b", status: "translated", markup: "Bonjour.", fromCache: false },
    ]);
    expect(batchesSent().slice(1)).toEqual([seg(RUN)]);
    expect(written()).toEqual(
      new Map([
        [keyOf(RUN), `fr: ${RUN}`],
        [keyOf("Hello."), "Bonjour."],
      ]),
    );
  });

  test("several_spilled_segments_are_retried_together_in_one_call", async () => {
    const { provider, translateBatch, batchesSent } = setup();
    provider.chat.mockResolvedValueOnce(
      Result.ok(complete("[1] Lisez\nici\n[2] Bonjour.\n[3] la\ndoc")),
    );

    const result = await translateBatch.execute(
      request([
        { id: "a", markup: "Read" },
        { id: "b", markup: "Hello." },
        { id: "c", markup: "the docs" },
      ]),
    );

    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: "fr: Read", fromCache: false },
      { id: "b", status: "translated", markup: "Bonjour.", fromCache: false },
      { id: "c", status: "translated", markup: "fr: the docs", fromCache: false },
    ]);
    expect(provider.chat).toHaveBeenCalledTimes(2);
    expect(batchesSent().at(-1)).toBe("[1] Read\n[2] the docs");
  });

  test("provider_forbidden_fails_the_whole_call_and_keeps_only_validated_segments_cached", async () => {
    const { provider, translateBatch, written } = setup({ maxSegmentsPerBatch: 1 });
    provider.chat.mockResolvedValueOnce(Result.ok(complete(seg("Bonjour."))));
    provider.chat.mockResolvedValueOnce(
      Result.fail(providerError("PROVIDER_FORBIDDEN_ORIGIN", "Ollama refused the origin.")),
    );

    const result = await translateBatch.execute(
      request([
        { id: "a", markup: "Hello." },
        { id: "b", markup: RUN },
      ]),
    );

    expect(result.getError().code).toBe("PROVIDER_FORBIDDEN_ORIGIN");
    expect(written()).toEqual(new Map([[keyOf("Hello."), "Bonjour."]]));
  });

  test("ten_segments_at_the_budget_boundary_never_exceed_max_input_tokens", async () => {
    const { provider, translateBatch, batchesSent } = setup({ maxSegmentsPerBatch: 100 });
    provider.chat.mockImplementation(echo((markup) => markup));
    const zeroBasedWrappers = encodeBatch(
      Array.from({ length: 10 }, (_, n) => ({ n, markup: "" })),
    );
    const markupChars = inputBudget * 3 - zeroBasedWrappers.length;
    const segments = Array.from({ length: 10 }, (_, index) => ({
      id: `s${index}`,
      markup: "a".repeat(Math.floor(markupChars / 10) + (index < markupChars % 10 ? 1 : 0)),
    }));

    const result = await translateBatch.execute(request(segments));

    expect(result.getValue().every((outcome) => outcome.status === "translated")).toBe(true);

    for (const batch of batchesSent()) {
      expect(estimateTokens(batch)).toBeLessThanOrEqual(inputBudget);
    }
  });

  test("segments_are_grouped_into_batches_under_the_context_budget", async () => {
    const { translateBatch, batchesSent } = setup({ maxSegmentsPerBatch: 100 });
    const segments = Array.from({ length: 40 }, (_, index) => ({
      id: `s${index}`,
      markup: `Paragraph ${String(index).padStart(2, "0")} ${"word ".repeat(58)}end.`,
    }));

    const result = await translateBatch.execute(request(segments));

    expect(result.getValue().every((outcome) => outcome.status === "translated")).toBe(true);
    expect(batchesSent()).toHaveLength(6);

    for (const batch of batchesSent())
      expect(estimateTokens(batch)).toBeLessThanOrEqual(inputBudget);
  });

  test("segments_are_emitted_as_soon_as_the_next_numbered_line_streams_in", async () => {
    const { provider, translateBatch } = setup();
    const onOutcome = emitted();
    const seenAfterEachDelta: number[] = [];
    provider.chat.mockImplementationOnce(
      streaming(["[1] Bon", "jour.\n", "[2", "] Lancez <x1", "/> maintenant."], () =>
        seenAfterEachDelta.push(onOutcome.mock.calls.length),
      ),
    );

    const result = await translateBatch.execute(
      request([
        { id: "a", markup: "Hello." },
        { id: "b", markup: RUN },
      ]),
      { onOutcome },
    );

    expect(seenAfterEachDelta).toEqual([0, 0, 0, 1, 1]);
    expect(onOutcome.mock.calls.map(([outcome]) => outcome)).toEqual(result.getValue());
    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: "Bonjour.", fromCache: false },
      { id: "b", status: "translated", markup: "Lancez <x1/> maintenant.", fromCache: false },
    ]);
  });

  test("long_plain_text_is_drafted_word_by_word_with_the_rest_of_the_original", async () => {
    const { provider, translateBatch, written } = setup();
    const { onDraft, drafts } = drafted();
    const translation = `Les forks partagent ${"leur code avec le projet amont ".repeat(5)}.`;
    provider.chat.mockImplementationOnce(
      streaming(["[1] Les", " forks", " par", translation.slice("Les forks par".length)]),
    );

    await translateBatch.execute(request([{ id: "a", markup: `<g1>${LONG_TEXT}</g1>` }]), {
      onDraft,
    });

    expect(drafts().slice(0, 2)).toEqual([
      `<g1>Les ${LONG_TEXT.slice("Forks ".length)}</g1>`,
      `<g1>Les forks ${LONG_TEXT.slice("Forks share ".length)}</g1>`,
    ]);
    expect([...written().values()]).toEqual([`<g1>${translation}</g1>`]);
  });

  test("tagged_or_short_text_is_drafted_only_once_its_line_ends", async () => {
    const { provider, translateBatch } = setup();
    const { onDraft, drafts } = drafted();
    provider.chat.mockImplementationOnce(
      streaming(["[1] Lancez <x1/>", " maintenant.", "\n", "[2] Au", " revoir."]),
    );

    await translateBatch.execute(
      request([
        { id: "a", markup: RUN },
        { id: "b", markup: "Bye." },
      ]),
      { onDraft },
    );

    expect(drafts()).toEqual(["Lancez <x1/> maintenant."]);
  });

  test("draft_of_a_line_that_spills_over_is_withdrawn_at_once", async () => {
    const { provider, translateBatch } = setup();
    const { onDraft, drafts } = drafted();
    const seen: number[] = [];
    provider.chat.mockImplementationOnce(
      streaming(["[1] Bonjour.\n", "ici"], () => seen.push(drafts().length)),
    );

    await translateBatch.execute(request([{ id: "a", markup: "Hello." }]), { onDraft });

    expect(seen).toEqual([1, 2]);
    expect(drafts()).toEqual(["Bonjour.", undefined]);
  });

  test("draft_of_a_cut_reply_is_withdrawn_before_the_next_try_and_never_cached", async () => {
    const { provider, translateBatch, written } = setup();
    const { onDraft, drafts } = drafted();
    provider.chat.mockImplementationOnce(async (_messages, options) => {
      options.onText?.("[1] Les forks partagent");

      return Result.ok(cut("[1] Les forks partagent"));
    });
    provider.chat.mockImplementationOnce(async () => {
      expect(drafts().at(-1)).toBeUndefined();

      return Result.ok(complete("Les forks partagent tout."));
    });

    await translateBatch.execute(request([{ id: "a", markup: LONG_TEXT }]), { onDraft });

    expect(drafts()).toHaveLength(2);
    expect([...written().values()]).toEqual(["Les forks partagent tout."]);
  });

  test("captions_are_never_drafted", async () => {
    const { provider, translateBatch } = setup();
    const { onDraft, drafts } = drafted();
    provider.chat.mockImplementationOnce(streaming(["[1] Les forks partagent", " tout."]));

    await translateBatch.execute(
      {
        ...request([{ id: "a", markup: LONG_TEXT }]),
        brief: {
          kind: "captions",
          videoId: "v",
          host: "www.youtube.com",
          topics: [],
          generated: false,
          preceding: [],
          known: [],
        },
      },
      { onDraft },
    );

    expect(drafts()).toEqual([]);
  });

  test("spilled_streamed_segment_is_retried_after_the_stream_and_emitted_once", async () => {
    const { provider, translateBatch, written } = setup();
    const onOutcome = emitted();
    let emittedDuringStream = 0;
    provider.chat.mockImplementationOnce(
      streaming(["[1] Lancez\nici\n[2] Bonjour.\n", "[3] Au revoir."], () => {
        emittedDuringStream = onOutcome.mock.calls.length;
      }),
    );
    provider.chat.mockResolvedValueOnce(Result.ok(complete(seg("Lancez <x1/> maintenant."))));

    await translateBatch.execute(
      request([
        { id: "a", markup: RUN },
        { id: "b", markup: "Hello." },
        { id: "c", markup: "Bye." },
      ]),
      { onOutcome },
    );

    expect(emittedDuringStream).toBe(1);
    expect(onOutcome.mock.calls.map(([outcome]) => outcome)).toEqual([
      { id: "b", status: "translated", markup: "Bonjour.", fromCache: false },
      { id: "c", status: "translated", markup: "Au revoir.", fromCache: false },
      { id: "a", status: "translated", markup: "Lancez <x1/> maintenant.", fromCache: false },
    ]);
    expect(provider.chat).toHaveBeenCalledTimes(2);
    expect(written()).toEqual(
      new Map([
        [keyOf("Hello."), "Bonjour."],
        [keyOf(RUN), "Lancez <x1/> maintenant."],
        [keyOf("Bye."), "Au revoir."],
      ]),
    );
  });

  test("reply_that_repeats_a_number_is_retried_whole_and_never_cached", async () => {
    const { provider, translateBatch, written } = setup();
    const onOutcome = emitted();
    provider.chat.mockImplementationOnce(
      streaming(["[1] Bonjour.\n", "[2] Au revoir.\n", "[1] Salut."]),
    );
    provider.chat.mockResolvedValueOnce(Result.ok(complete("Bonjour à tous.")));
    provider.chat.mockResolvedValueOnce(Result.ok(complete("Au revoir.")));

    const result = await translateBatch.execute(
      request([
        { id: "a", markup: "Hello." },
        { id: "b", markup: "Bye." },
      ]),
      { onOutcome },
    );

    expect(provider.chat).toHaveBeenCalledTimes(3);
    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: "Bonjour à tous.", fromCache: false },
      { id: "b", status: "translated", markup: "Au revoir.", fromCache: false },
    ]);
    expect(
      onOutcome.mock.calls.map(([outcome]) => outcome).filter((outcome) => outcome.id === "a"),
    ).toEqual([
      { id: "a", status: "translated", markup: "Bonjour.", fromCache: false },
      { id: "a", status: "translated", markup: "Bonjour à tous.", fromCache: false },
    ]);
    expect(written()).toEqual(
      new Map([
        [keyOf("Hello."), "Bonjour à tous."],
        [keyOf("Bye."), "Au revoir."],
      ]),
    );
  });

  test("same_markup_on_two_hosts_is_translated_once_per_host", async () => {
    const { provider, translateBatch } = setup();
    const segments = [{ id: "a", markup: "Sign in" }];

    await translateBatch.execute(request(segments));
    await translateBatch.execute({
      ...request(segments),
      brief: { ...brief, sourceLanguage: "en", host: "evil.example" },
    });
    await translateBatch.execute(request(segments));

    expect(provider.chat).toHaveBeenCalledTimes(2);
  });

  test("caption_and_page_segments_with_same_text_use_distinct_cache_keys", async () => {
    const { provider, translateBatch, written } = setup();
    const captionBrief: CaptionBrief = {
      kind: "captions",
      videoId: "dQw4w9WgXcQ",
      host: brief.host,
      topics: ["forks", "Git Weekly"],
      generated: false,
      preceding: [],
      known: [],
    };
    const segments = [{ id: "a", markup: "Sign in" }];

    await translateBatch.execute(request(segments));
    await translateBatch.execute({ ...request(segments), brief: captionBrief });

    expect(provider.chat).toHaveBeenCalledTimes(2);
    expect([...written().keys()]).toHaveLength(2);
    expect(PROMPT_VERSION).not.toBe(CAPTION_PROMPT_VERSION);
  });

  test("a_caption_is_reused_within_its_video_whatever_the_lines_around_it", async () => {
    const { provider, translateBatch } = setup();
    const captionBrief: CaptionBrief = {
      kind: "captions",
      videoId: "dQw4w9WgXcQ",
      host: "www.youtube.com",
      topics: ["forks", "Git Weekly"],
      generated: false,
      preceding: [],
      known: [],
    };
    const translateIn = (changes: Partial<CaptionBrief>) =>
      translateBatch.execute({
        ...request([{ id: "a", markup: "Sign in" }]),
        brief: { ...captionBrief, ...changes },
      });

    await translateIn({});
    await translateIn({
      preceding: ["Look."],
      known: [{ source: "Sign here.", translation: "Signez ici." }],
    });
    expect(provider.chat).toHaveBeenCalledTimes(1);

    await translateIn({ videoId: "9bZkp7q19f0" });
    expect(provider.chat).toHaveBeenCalledTimes(2);
  });

  test("a_shorter_version_has_its_own_cache_key_and_is_asked_only_once", async () => {
    const { provider, translateBatch, written } = setup();
    const shortening = { maxLength: 9, draft: "Lancez-le donc maintenant." };

    await translateBatch.execute(request([{ id: "a", markup: RUN }]));
    provider.chat.mockImplementation(async () => Result.ok(complete("nothing\nusable\nat all")));
    const result = await translateBatch.execute(
      request([
        { id: "a", markup: RUN, shortening },
        { id: "b", markup: RUN, shortening: { ...shortening, maxLength: 8 } },
      ]),
    );

    expect(provider.chat).toHaveBeenCalledTimes(2);
    expect(result.getValue().map(({ status }) => status)).toEqual(["failed", "failed"]);
    expect(written().size).toBe(1);
  });

  test("page_cache_key_is_unchanged_by_the_caption_version", async () => {
    const { written, translateBatch } = setup();

    await translateBatch.execute(request([{ id: "a", markup: "Sign in" }]));

    const [key] = [...written().keys()];

    expect(key).toBe(keyOf("Sign in"));
    expect(key).toEndWith(`\u001f${PROMPT_VERSION})`);
  });

  test("identical_markup_is_sent_once_and_fanned_out", async () => {
    const { translateBatch, batchesSent } = setup();
    const onOutcome = emitted();

    const result = await translateBatch.execute(
      request([
        { id: "a", markup: "Hello." },
        { id: "b", markup: RUN },
        { id: "c", markup: "Hello." },
      ]),
      { onOutcome },
    );

    expect(batchesSent()).toEqual([
      encodeBatch([
        { n: 1, markup: "Hello." },
        { n: 2, markup: RUN },
      ]),
    ]);
    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: "fr: Hello.", fromCache: false },
      { id: "b", status: "translated", markup: `fr: ${RUN}`, fromCache: false },
      { id: "c", status: "translated", markup: "fr: Hello.", fromCache: false },
    ]);
    expect(onOutcome.mock.calls.map(([outcome]) => outcome.id).sort()).toEqual(["a", "b", "c"]);
  });

  test("cancelled_signal_stops_before_the_next_batch_and_returns_REQUEST_CANCELLED", async () => {
    const { provider, translateBatch, written } = setup({ maxSegmentsPerBatch: 1 });
    const controller = new AbortController();
    provider.chat.mockImplementationOnce(async () => {
      controller.abort();

      return Result.ok(complete(seg("Bonjour.")));
    });

    const result = await translateBatch.execute(
      request([
        { id: "a", markup: "Hello." },
        { id: "b", markup: RUN },
      ]),
      { signal: controller.signal },
    );

    expect(result.getError()).toEqual(requestCancelled());
    expect(provider.chat).toHaveBeenCalledTimes(1);
    expect(provider.chat.mock.calls[0]?.[1].signal).toBe(controller.signal);
    expect(written()).toEqual(new Map([[keyOf("Hello."), "Bonjour."]]));
  });

  test("reply_budget_follows_the_source_so_a_runaway_reply_stops_early", async () => {
    const { provider, translateBatch } = setup();
    const long = `${"Translation moves meaning between languages. ".repeat(20)}`.trim();
    provider.chat.mockImplementation(echo(french));

    await translateBatch.execute(request([{ id: "a", markup: "Hello." }]));
    await translateBatch.execute(request([{ id: "b", markup: long }]));
    const [short, wide] = provider.chat.mock.calls.map(([, options]) => options.maxOutputTokens);

    expect(short).toBeLessThan(96);
    expect(wide).toBeGreaterThan(long.length / 3);
  });

  test("empty_group_dropped_by_the_model_is_restored_cached_and_not_requested_again", async () => {
    const markup = "About forks<g2></g2>";
    const first = setup();
    first.provider.chat.mockResolvedValue(Result.ok(complete(seg("À propos des forks"))));

    const result = await first.translateBatch.execute(request([{ id: "a", markup }]));

    expect(first.batchesSent()).toEqual([seg("About forks")]);
    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: "À propos des forks<g2></g2>", fromCache: false },
    ]);

    const second = setup({ cached: first.written() });

    await second.translateBatch.execute(request([{ id: "a", markup }]));

    expect(second.provider.chat).not.toHaveBeenCalled();
  });

  test("empty_groups_return_to_their_source_position_between_kept_placeholders", async () => {
    const { translateBatch, batchesSent } = setup();
    const markup = "<g1></g1>Run <x2/><g3></g3> now <g4>here</g4>.";

    const result = await translateBatch.execute(request([{ id: "a", markup }]));

    expect(batchesSent()).toEqual([seg("Run <x2/> now <g4>here</g4>.")]);
    expect(result.getValue()).toEqual([
      {
        id: "a",
        status: "translated",
        markup: "<g1></g1>fr: Run <x2/><g3></g3> now <g4>here</g4>.",
        fromCache: false,
      },
    ]);
  });

  test("empty_group_after_text_stays_after_the_text_and_not_after_the_previous_atom", async () => {
    const { provider, translateBatch } = setup();
    provider.chat.mockResolvedValue(Result.ok(complete(seg("À propos des forks"))));

    const result = await translateBatch.execute(
      request([{ id: "a", markup: "<x1/>About forks<g2></g2>" }]),
    );

    expect(result.getValue()).toEqual([
      {
        id: "a",
        status: "translated",
        markup: "<x1/>À propos des forks<g2></g2>",
        fromCache: false,
      },
    ]);
  });

  test("empty_group_at_the_start_before_text_stays_at_the_start", async () => {
    const { provider, translateBatch } = setup();
    provider.chat.mockResolvedValue(Result.ok(complete(seg("À propos des forks"))));

    const result = await translateBatch.execute(
      request([{ id: "a", markup: "<g2></g2>About forks<x1/>" }]),
    );

    expect(result.getValue()).toEqual([
      {
        id: "a",
        status: "translated",
        markup: "<g2></g2>À propos des forks<x1/>",
        fromCache: false,
      },
    ]);
  });

  test("segment_wrapped_in_one_group_is_sent_unwrapped_and_rewrapped", async () => {
    const { translateBatch, batchesSent, written } = setup();
    const markup = "<g1><g2>Pull requests</g2></g1>";

    const result = await translateBatch.execute(request([{ id: "a", markup }]));

    expect(batchesSent()).toEqual([seg("Pull requests")]);
    expect(result.getValue()).toEqual([
      {
        id: "a",
        status: "translated",
        markup: "<g1><g2>fr: Pull requests</g2></g1>",
        fromCache: false,
      },
    ]);
    expect(written()).toEqual(new Map([[keyOf(markup), "<g1><g2>fr: Pull requests</g2></g1>"]]));
  });

  test("edge_atoms_and_wrapping_groups_are_sent_as_bare_text_and_restored", async () => {
    const { translateBatch, batchesSent, written } = setup();
    const markup = "<x1/> <g2><g3>Get <g4>started</g4> now</g3></g2> <x5/>";
    const translated = "<x1/> <g2><g3>fr: Get <g4>started</g4> now</g3></g2> <x5/>";

    const result = await translateBatch.execute(request([{ id: "a", markup }]));

    expect(batchesSent()).toEqual([seg("Get <g4>started</g4> now")]);
    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: translated, fromCache: false },
    ]);
    expect(written()).toEqual(new Map([[keyOf(markup), translated]]));
  });

  test("space_between_an_edge_atom_and_its_text_survives_peeling", async () => {
    const { translateBatch, batchesSent } = setup();

    const result = await translateBatch.execute(
      request([
        { id: "a", markup: "<x1/> Fork" },
        { id: "b", markup: "Star <x2/>" },
        { id: "c", markup: "<x3/> <g4> Watch </g4>" },
      ]),
    );

    expect(batchesSent()).toEqual(["[1] Fork\n[2] Star\n[3] Watch"]);
    expect(
      result.getValue().map((outcome) => outcome.status === "translated" && outcome.markup),
    ).toEqual(["<x1/> fr: Fork", "fr: Star <x2/>", "<x3/> <g4> fr: Watch </g4>"]);
  });

  test("structure_check_still_guards_the_core_left_after_edge_peeling", async () => {
    const { provider, translateBatch } = setup();
    provider.chat.mockResolvedValue(Result.ok(complete(seg("Démarrez maintenant"))));

    const result = await translateBatch.execute(
      request([{ id: "a", markup: "<x1/> <g2><g3>Get <g4>started</g4> now</g3></g2>" }]),
    );

    expect(result.getValue()).toMatchObject([
      { markup: "<x1/> <g2><g3>Démarrez maintenant</g3></g2>", lostGroups: 1 },
    ]);
  });

  test("default_guidelines_keep_existing_cache_keys", async () => {
    const pinned = `sha(${cacheKey({
      sourceMarkup: RUN,
      source,
      target,
      scope: brief.host,
      providerId: "ollama",
      model: "translategemma:12b",
      promptVersion: "6",
    })})`;

    for (const guidelines of ["", DEFAULT_GUIDELINES]) {
      const { provider, translateBatch } = setup({
        guidelines,
        cached: new Map([[pinned, "Lancez <x1/>."]]),
      });

      const result = await translateBatch.execute(request([{ id: "a", markup: RUN }]));

      expect(result.getValue()).toEqual([
        { id: "a", status: "translated", markup: "Lancez <x1/>.", fromCache: true },
      ]);
      expect(provider.chat).not.toHaveBeenCalled();
    }
  });

  test("custom_guidelines_change_only_their_own_keys", async () => {
    const formal = setup({
      guidelines: "Use formal French.",
      cached: new Map([[keyOf(RUN), "x"]]),
    });
    const casual = setup({ guidelines: "Use casual French." });

    await formal.translateBatch.execute(request([{ id: "a", markup: RUN }]));
    await casual.translateBatch.execute(request([{ id: "a", markup: RUN }]));

    const [formalKey] = [...formal.written().keys()];
    const [casualKey] = [...casual.written().keys()];

    expect(formal.provider.chat).toHaveBeenCalledTimes(1);
    expect(formalKey).toContain(`${PROMPT_VERSION}+`);
    expect(formalKey).not.toBe(keyOf(RUN));
    expect(casualKey).not.toBe(formalKey);
  });

  test("marks_the_model_invents_never_reach_the_page_even_from_a_repair", async () => {
    const { provider, translateBatch } = setup();
    provider.chat
      .mockResolvedValueOnce(
        Result.ok(complete(seg("Une demande de tirage cr&eacute;&eacute;e <&g4>ici."))),
      )
      .mockResolvedValueOnce(Result.ok(complete(seg("<x1/>demande de tirage"))));

    const result = await translateBatch.execute(
      request([{ id: "a", markup: "A <g1>pull request</g1> created here." }]),
    );

    expect(result.getValue()).toMatchObject([
      { markup: "Une <g1>demande de tirage</g1> créée ici." },
    ]);
  });

  test("the_surroundings_reach_the_model_but_never_the_cache_key", async () => {
    const { provider, translateBatch } = setup();
    const near = (previous: string): TranslateBatchInput => ({
      ...request([{ id: "a", markup: "Raise the bow." }]),
      surroundings: { section: "Archery", previous },
    });

    await translateBatch.execute(near("Stand sideways."));
    const moved = await translateBatch.execute(near("Something else."));

    expect(provider.chat).toHaveBeenCalledTimes(1);
    expect(provider.chat.mock.calls[0]?.[0].at(-1)?.content).toContain(
      'right after "Stand sideways.", in the section "Archery"',
    );
    expect(moved.getValue()[0]).toMatchObject({ status: "translated", fromCache: true });
  });

  describe("when_the_surroundings_leak_into_a_translation", () => {
    const previous = "You can create one, but you will more likely get it from another operation.";
    const leaked = "Constructeur : vous pouvez en créer un, mais une autre opération le renvoie";
    const near = (segments: SegmentRequest[]): TranslateBatchInput => ({
      ...request(segments),
      surroundings: { section: "Request", previous },
    });
    const sendsSurroundings = (messages: ChatMessage[]): boolean =>
      messages.at(-1)?.content.includes(previous) ?? false;

    test("the_segment_is_asked_once_more_without_them_and_the_leak_is_never_shown_nor_cached", async () => {
      const { provider, translateBatch, written } = setup();
      const onOutcome = emitted();
      const { onDraft, drafts } = drafted();
      provider.chat.mockImplementationOnce(streaming([`[1] ${leaked}`, "\n[2] Propriétés"]));
      provider.chat.mockImplementationOnce(streaming(["[1] Constructeur", "\n"]));

      const result = await translateBatch.execute(
        near([
          { id: "a", markup: "Constructor" },
          { id: "b", markup: "Properties" },
        ]),
        { onOutcome, onDraft },
      );

      expect(result.getValue()).toMatchObject([
        { id: "a", markup: "Constructeur" },
        { id: "b", markup: "Propriétés" },
      ]);
      expect(provider.chat.mock.calls.map(([messages]) => sendsSurroundings(messages))).toEqual([
        true,
        false,
      ]);
      expect(sentBatch(provider.chat.mock.calls[1]?.[0] ?? [])).toBe("[1] Constructor");
      expect(JSON.stringify([onOutcome.mock.calls, drafts()])).not.toContain("opération");
      expect([...written().values()].toSorted()).toEqual(["Constructeur", "Propriétés"]);
    });

    test("a_long_text_is_not_drafted_while_they_may_leak", async () => {
      const { provider, translateBatch } = setup();
      const { onDraft, drafts } = drafted();
      provider.chat.mockImplementationOnce(streaming(["[1] Vous pouvez", " en créer", " un"]));

      await translateBatch.execute(near([{ id: "a", markup: LONG_TEXT }]), { onDraft });

      expect(drafts()).toEqual([]);
    });

    test("a_reply_cut_by_the_leak_is_asked_again_without_them", async () => {
      const { provider, translateBatch } = setup();
      provider.chat.mockImplementation(async (messages) =>
        sendsSurroundings(messages) ? Result.ok(cut(seg(leaked))) : echo(french)(messages),
      );

      const result = await translateBatch.execute(near([{ id: "a", markup: "Constructor" }]));

      expect(result.getValue()).toMatchObject([{ markup: "fr: Constructor" }]);
      expect(provider.chat).toHaveBeenCalledTimes(2);
    });

    test("a_reply_with_tags_that_were_never_sent_is_asked_again_without_them", async () => {
      const { provider, translateBatch, written } = setup();
      const onOutcome = emitted();
      provider.chat.mockImplementationOnce(streaming(["[1] <x1/> Aidez MDN.", "\n[2] Fin", "\n"]));
      provider.chat.mockImplementationOnce(streaming(["[1] Promesse", "\n"]));

      await translateBatch.execute(
        near([
          { id: "a", markup: "Promise" },
          { id: "b", markup: "End" },
        ]),
        { onOutcome },
      );

      expect(JSON.stringify(onOutcome.mock.calls)).not.toContain("Aidez");
      expect([...written().values()].toSorted()).toEqual(["Fin", "Promesse"]);
    });

    test("a_segment_they_keep_unreadable_is_asked_again_without_them", async () => {
      const { provider, translateBatch } = setup();
      provider.chat.mockImplementation(async (messages) =>
        sendsSurroundings(messages)
          ? Result.ok(complete("Constructeur\nune autre opération"))
          : echo(french)(messages),
      );

      const result = await translateBatch.execute(near([{ id: "a", markup: "Constructor" }]));

      expect(result.getValue()).toMatchObject([{ markup: "fr: Constructor" }]);
    });

    test("a_translation_that_is_long_without_them_is_kept", async () => {
      const { provider, translateBatch } = setup();
      provider.chat.mockImplementation(echo(() => leaked));

      const result = await translateBatch.execute(near([{ id: "a", markup: "Constructor" }]));

      expect(result.getValue()).toMatchObject([{ status: "translated", markup: leaked }]);
      expect(provider.chat).toHaveBeenCalledTimes(2);
    });
  });

  test("a_segment_whose_term_did_not_fit_in_the_request_is_not_cached", async () => {
    const glossary = Array.from({ length: 30 }, (_, index) => ({
      term: `word${index + 10}`,
      translation: "",
      target: "",
      site: "",
    }));
    const { translateBatch } = setup({ glossary });
    const segments = [0, 15].map((start) => ({
      id: `${start}`,
      markup: glossary
        .slice(start, start + 15)
        .map(({ term }) => term)
        .join(" and "),
    }));

    await translateBatch.execute(request(segments));
    const again = await translateBatch.execute(request(segments));

    expect(again.getValue()).toMatchObject([{ fromCache: true }, { fromCache: false }]);
  });

  test("a_glossary_term_asks_again_only_the_segments_that_hold_it", async () => {
    const { provider, translateBatch, batchesSent } = setup({
      cached: new Map([
        [keyOf("Two forks."), "Deux fourches."],
        [keyOf(RUN), "Lancez <x1/>."],
      ]),
      glossary: [
        { term: "fork", translation: "bifurcation", target: "fr", site: "" },
        { term: "branch", translation: "", target: "", site: "" },
      ],
    });
    const asked = request([
      { id: "a", markup: "Two forks." },
      { id: "b", markup: RUN },
    ]);

    await translateBatch.execute(asked);
    await translateBatch.execute(asked);

    const prompt = provider.chat.mock.calls[0]?.[0].at(-1)?.content ?? "";

    expect(batchesSent()).toEqual([seg("Two forks.")]);
    expect(prompt).toContain('"fork" is translated as "bifurcation"');
    expect(prompt).not.toContain('"branch"');
  });

  test("placeholder_copied_instead_of_the_numbers_is_read_in_order_in_one_call", async () => {
    const { provider, translateBatch } = setup();
    provider.chat.mockResolvedValueOnce(Result.ok(complete("[N] 1. Bonjour.\n[N] 2. Au revoir.")));

    const result = await translateBatch.execute(
      request([
        { id: "a", markup: "Hello." },
        { id: "b", markup: "Bye." },
      ]),
    );

    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: "Bonjour.", fromCache: false },
      { id: "b", status: "translated", markup: "Au revoir.", fromCache: false },
    ]);
    expect(provider.chat).toHaveBeenCalledTimes(1);
  });

  test("reply_with_extra_lines_is_corrected_by_halves_and_never_cached", async () => {
    const { provider, translateBatch, written, batchesSent } = setup();
    const onOutcome = emitted();
    provider.chat.mockImplementationOnce(
      streaming(["[1] Un\n", "[2] suite de un\n", "[3] Deux\n", "[4] Trois\n", "[5] Quatre"]),
    );

    const result = await translateBatch.execute(
      request(["One", "Two", "Three", "Four"].map((markup) => ({ id: markup, markup }))),
      { onOutcome },
    );

    const corrected = ["One", "Two", "Three", "Four"].map(
      (markup): SegmentOutcome => ({
        id: markup,
        status: "translated",
        markup: `fr: ${markup}`,
        fromCache: false,
      }),
    );
    const lastShown = new Map(onOutcome.mock.calls.map(([outcome]) => [outcome.id, outcome]));

    expect(result.getValue()).toEqual(corrected);
    expect([...lastShown.values()]).toEqual(corrected);
    expect(batchesSent().slice(1)).toEqual(["[1] One\n[2] Two", "[1] Three\n[2] Four"]);
    expect([...written().values()]).toEqual(["fr: One", "fr: Two", "fr: Three", "fr: Four"]);
  });

  test("unusable_replies_never_repeat_a_request_and_stop_after_the_units", async () => {
    const { provider, translateBatch, batchesSent, written } = setup();
    const markups = ["One", "Two", "Three", "Four", "Five", "Six"];
    provider.chat.mockResolvedValue(Result.ok(complete("")));

    const result = await translateBatch.execute(
      request(markups.map((markup) => ({ id: markup, markup }))),
    );

    expect(batchesSent()).toEqual([
      "[1] One\n[2] Two\n[3] Three\n[4] Four\n[5] Five\n[6] Six",
      "[1] One\n[2] Two\n[3] Three",
      "[1] One",
      "[1] Two",
      "[1] Three",
      "[1] Four\n[2] Five\n[3] Six",
      "[1] Four",
      "[1] Five",
      "[1] Six",
    ]);
    expect(result.getValue().every((outcome) => outcome.status === "failed")).toBe(true);
    expect(written().size).toBe(0);
  });

  test("unusable_reply_to_a_single_segment_is_asked_once_more_without_a_number", async () => {
    const { provider, translateBatch, batchesSent } = setup();
    provider.chat.mockResolvedValueOnce(Result.ok(complete("")));
    provider.chat.mockResolvedValueOnce(Result.ok(complete("Bonjour.")));

    const result = await translateBatch.execute(request([{ id: "a", markup: "Hello." }]));

    expect(batchesSent()).toEqual(["[1] Hello.", "Hello."]);
    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: "Bonjour.", fromCache: false },
    ]);
  });

  test("single_segment_answered_on_several_lines_keeps_all_of_them", async () => {
    const { provider, translateBatch } = setup();
    provider.chat.mockResolvedValueOnce(Result.ok(complete("[1] Bonjour.\n[2] Ça va ?")));

    const result = await translateBatch.execute(
      request([{ id: "a", markup: "hello how are you" }]),
    );

    expect(result.getValue()).toEqual([
      { id: "a", status: "translated", markup: "Bonjour. Ça va ?", fromCache: false },
    ]);
    expect(provider.chat).toHaveBeenCalledTimes(1);
  });

  test("cut_batch_keeps_the_whole_segments_and_asks_only_for_the_cut_and_missing_ones", async () => {
    const { provider, translateBatch, written, batchesSent } = setup();
    provider.chat.mockResolvedValueOnce(Result.ok(cut("[1] Un.\n[2] Deux.\n[3] Tro")));

    const result = await translateBatch.execute(
      request(["One", "Two", "Three", "Four"].map((markup) => ({ id: markup, markup }))),
    );

    expect(batchesSent().slice(1)).toEqual(["[1] Three\n[2] Four"]);
    expect(
      result.getValue().map((outcome) => outcome.status === "translated" && outcome.markup),
    ).toEqual(["Un", "Deux", "fr: Three", "fr: Four"]);
    expect([...written().values()]).toEqual(["Un", "Deux", "fr: Three", "fr: Four"]);
  });

  test("cut_single_segment_is_asked_once_more_with_a_larger_limit", async () => {
    const { provider, translateBatch, written } = setup();
    provider.chat.mockResolvedValueOnce(Result.ok(cut("[1] Bonjour.\n[2] Comment al")));
    provider.chat.mockResolvedValueOnce(Result.ok(complete("Bonjour. Comment allez-vous ?")));

    await translateBatch.execute(request([{ id: "a", markup: "Hello. How are you?" }]));
    const [usual, larger] = provider.chat.mock.calls.map(([, options]) => options.maxOutputTokens);

    expect(provider.chat).toHaveBeenCalledTimes(2);
    expect(larger).toBeGreaterThan(usual ?? Number.POSITIVE_INFINITY);
    expect(larger).toBeLessThan(CONTEXT_TOKENS);
    expect([...written().values()]).toEqual(["Bonjour. Comment allez-vous ?"]);
  });

  test("replies_always_cut_never_repeat_a_request_and_leave_the_segments_failed", async () => {
    const { provider, translateBatch, written, batchesSent } = setup();
    provider.chat.mockResolvedValue(Result.ok(cut("[1] Bon")));

    const result = await translateBatch.execute(
      request(["One", "Two", "Three"].map((markup) => ({ id: markup, markup }))),
    );

    expect(batchesSent()).toEqual([
      "[1] One\n[2] Two\n[3] Three",
      "[1] One\n[2] Two",
      "[1] One",
      "One",
      "[1] Two",
      "Two",
      "[1] Three",
      "Three",
    ]);
    expect(result.getValue()).toEqual(
      ["One", "Two", "Three"].map((id) => ({ id, status: "failed", code: "SEGMENT_TOO_LONG" })),
    );
    expect(written().size).toBe(0);
  });

  test("server_refusing_the_larger_limit_leaves_only_that_segment_failed", async () => {
    const { provider, translateBatch, written } = setup();
    provider.chat.mockImplementation(refusingLargerLimit(cutOn("Two")));

    const result = await translateBatch.execute(
      request(["One", "Two", "Three"].map((markup) => ({ id: markup, markup }))),
    );

    expect(result.getValue()).toEqual([
      { id: "One", status: "translated", markup: "fr: One", fromCache: false },
      { id: "Two", status: "failed", code: "SEGMENT_TOO_LONG" },
      { id: "Three", status: "translated", markup: "fr: Three", fromCache: false },
    ]);
    expect([...written().values()]).toEqual(["fr: One", "fr: Three"]);
  });

  test("unreachable_server_during_the_larger_try_fails_the_whole_call", async () => {
    const { provider, translateBatch } = setup();
    const unreachable = providerError("PROVIDER_UNREACHABLE", "Down.");
    provider.chat.mockResolvedValueOnce(Result.ok(cut("[1] Bon")));
    provider.chat.mockResolvedValueOnce(Result.fail(unreachable));

    const result = await translateBatch.execute(request([{ id: "a", markup: "Hello." }]));

    expect(result.getError()).toEqual(unreachable);
  });

  test("model_that_cuts_everything_gets_three_larger_tries_then_one_request_per_batch", async () => {
    const { provider, translateBatch, written, batchesSent } = setup();
    const markups = Array.from({ length: 24 }, (_, index) => `Passage ${index + 1}`);
    provider.chat.mockResolvedValue(Result.ok(cut("")));

    const result = await translateBatch.execute(
      request(markups.map((markup) => ({ id: markup, markup }))),
    );

    const larger = batchesSent().filter((sent) => !NUMBER.test(sent));
    const asked = provider.chat.mock.calls.map(([messages, { maxOutputTokens }]) =>
      JSON.stringify([messages, maxOutputTokens]),
    );

    expect(larger).toEqual(["Passage 1", "Passage 2", "Passage 3"]);
    expect(asked).toHaveLength(16);
    expect(new Set(asked).size).toBe(16);
    expect(
      result
        .getValue()
        .every((outcome) => outcome.status === "failed" && outcome.code === "SEGMENT_TOO_LONG"),
    ).toBe(true);
    expect(written().size).toBe(0);
  });

  test("one_delivered_segment_gives_the_larger_tries_back", async () => {
    const { provider, translateBatch, batchesSent } = setup();
    const long = (names: string[]): SegmentRequest[] =>
      names.map((name) => ({ id: name, markup: `Long ${name}` }));
    provider.chat.mockImplementation(cutOn("Long"));

    await translateBatch.execute(request(long(["A", "B", "C", "D"])));
    await translateBatch.execute(request([{ id: "short", markup: "Short" }]));
    await translateBatch.execute(request(long(["E"])));

    expect(batchesSent().filter((sent) => !NUMBER.test(sent))).toEqual([
      "Long A",
      "Long B",
      "Long C",
      "Long E",
    ]);
  });

  test("larger_tries_are_counted_across_requests", async () => {
    const { provider, translateBatch, batchesSent } = setup();
    const long = (names: string[]): SegmentRequest[] =>
      names.map((name) => ({ id: name, markup: `Long ${name}` }));
    provider.chat.mockImplementation(cutOn("Long"));

    await translateBatch.execute(request(long(["A", "B"])));
    await translateBatch.execute(request(long(["C", "D"])));

    expect(batchesSent().filter((sent) => !NUMBER.test(sent))).toEqual([
      "Long A",
      "Long B",
      "Long C",
    ]);
  });

  test("a_segment_with_a_failed_piece_has_its_other_pieces_left_unasked", async () => {
    const { provider, translateBatch, batchesSent } = setup({ maxSegmentsPerBatch: 1 });
    provider.chat.mockResolvedValue(Result.ok(cut("")));

    const result = await translateBatch.execute(request([{ id: "a", markup: sentences(200) }]));

    const asked = new Set(batchesSent().map((sent) => sent.replace(NUMBER, "")));

    expect(asked.size).toBe(1);
    expect(result.getValue()).toEqual([{ id: "a", status: "failed", code: "SEGMENT_TOO_LONG" }]);
  });

  test("a_failed_call_still_waits_for_the_translations_being_saved", async () => {
    const { provider, cache, translateBatch } = setup({ maxSegmentsPerBatch: 1 });
    const saved: string[] = [];
    cache.setMany.mockImplementation(async (entries) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      saved.push(...entries.values());
    });
    provider.chat.mockImplementationOnce(echo(french));
    provider.chat.mockResolvedValueOnce(
      Result.fail(providerError("PROVIDER_UNREACHABLE", "The provider is unreachable.")),
    );

    const result = await translateBatch.execute(
      request([
        { id: "a", markup: "One." },
        { id: "b", markup: "Two." },
      ]),
    );

    expect(result.isFailure).toBe(true);
    expect(saved).toEqual(["fr: One."]);
  });

  test("cut_segment_is_not_asked_again_when_the_context_leaves_no_larger_limit", async () => {
    const { provider, translateBatch } = setup();
    provider.chat.mockResolvedValue(Result.ok(cut("[1] Les fourches")));
    const markup = "a".repeat((inputBudget - 10) * 3);

    const result = await translateBatch.execute(request([{ id: "a", markup }]));

    expect(provider.chat).toHaveBeenCalledTimes(1);
    expect(result.getValue()).toEqual([{ id: "a", status: "failed", code: "SEGMENT_TOO_LONG" }]);
  });

  test("cut_shorter_version_is_dropped_without_another_request", async () => {
    const { provider, translateBatch, written } = setup();
    provider.chat.mockResolvedValue(Result.ok(cut("[1] Lancez")));

    const result = await translateBatch.execute(
      request([
        { id: "a", markup: "Run it now.", shortening: { maxLength: 9, draft: "Lancez-le donc." } },
      ]),
    );

    expect(provider.chat).toHaveBeenCalledTimes(1);
    expect(result.getValue()[0]?.status).toBe("failed");
    expect(written().size).toBe(0);
  });
});
