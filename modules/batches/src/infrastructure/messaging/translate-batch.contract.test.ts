import { describe, expect, test } from "bun:test";
import { Option } from "@lambe/kernel/option";
import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { batchRequestOf } from "../../application/dto/translate-batch.dto";
import {
  clientMessageSchema,
  toBatchRequestDto,
  translateBatchResponseSchema,
  translateMessage,
  translateMessageSchema,
  workerMessageSchema,
} from "./translate-batch.contract";

const code = (value: string): LanguageCode => LanguageCode.create(value).getValue();

const request: BatchRequest = {
  segments: [{ id: "0", markup: "Fork a <g1>repo</g1>" }],
  source: Option.some(code("en")),
  target: code("pt-BR"),
  brief: {
    kind: "page",
    host: "docs.github.com",
    url: "https://docs.github.com/fork-a-repo",
    title: "Fork a repo",
    description: "",
    headings: ["Forking"],
    sourceLanguage: Option.none(),
  },
  cachePolicy: "refresh",
  surroundings: { section: "Forking", previous: "Open the repo." },
};

describe("translate batch contract", () => {
  test("request_dto_roundtrips_language_codes_and_policy", () => {
    const message = JSON.parse(JSON.stringify(translateMessage("7", request)));
    const parsed = translateMessageSchema.parse(message);
    const restored = batchRequestOf(parsed.payload).getValue();

    expect(restored.source.unwrap().value).toBe("en");
    expect(restored.target.value).toBe("pt-BR");
    expect(restored.brief).toMatchObject({ kind: "page", headings: ["Forking"] });
    expect(restored.brief.kind === "page" && restored.brief.sourceLanguage.isNone()).toBe(true);
    expect(restored.cachePolicy).toBe("refresh");
    expect(restored.segments).toEqual(request.segments);
    expect(restored.surroundings).toEqual(request.surroundings);
  });

  test("caption_brief_survives_the_port_roundtrip", () => {
    const captions: BatchRequest = {
      ...request,
      segments: [
        {
          id: "0",
          markup: "So here it is.",
          shortening: { maxLength: 12, draft: "Alors le voici donc." },
        },
      ],
      brief: {
        kind: "captions",
        videoId: "dQw4w9WgXcQ",
        host: "www.youtube.com",
        topics: ["forks", "Git Weekly"],
        generated: true,
        preceding: ["So you want a fork."],
        known: [{ source: "A fork is a copy.", translation: "Un fork est une copie." }],
      },
    };
    const message = JSON.parse(JSON.stringify(translateMessage("8", captions)));
    const restored = batchRequestOf(translateMessageSchema.parse(message).payload).getValue();

    expect(restored.brief).toEqual(captions.brief);
    expect(restored.segments).toEqual(captions.segments);
  });

  test("brief_without_kind_is_rejected", () => {
    const { kind: _kind, ...brief } = toBatchRequestDto(request).brief;
    const parsed = translateMessageSchema.safeParse({
      type: "translate",
      requestId: "9",
      payload: { ...toBatchRequestDto(request), brief },
    });

    expect(parsed.success).toBe(false);
  });

  test("rejects_unknown_message_types_on_both_sides", () => {
    const client = clientMessageSchema.safeParse({
      type: "lambe/unknown",
      requestId: "1",
      payload: toBatchRequestDto(request),
    });
    const worker = workerMessageSchema.safeParse({ type: "progress", requestId: "1" });

    expect(client.success).toBe(false);
    expect(worker.success).toBe(false);
  });

  test("error_response_keeps_code_and_message", () => {
    const error: ProviderError = {
      code: "PROVIDER_FORBIDDEN_ORIGIN",
      message: "Set OLLAMA_ORIGINS.",
    };
    const parsed = translateBatchResponseSchema.parse(
      JSON.parse(JSON.stringify({ ok: false, error })),
    );

    expect(parsed).toEqual({ ok: false, error });
  });

  test("outcomes_keep_tolerated_losses_and_the_empty_translation_code", () => {
    const outcomes: SegmentOutcome[] = [
      { id: "0", status: "translated", markup: "Lisez la doc", fromCache: false, lostGroups: 1 },
      { id: "1", status: "failed", code: "TRANSLATION_EMPTY" },
    ];
    const parsed = translateBatchResponseSchema.parse(
      JSON.parse(JSON.stringify({ ok: true, outcomes })),
    );

    expect(parsed).toEqual({ ok: true, outcomes });
  });
});
