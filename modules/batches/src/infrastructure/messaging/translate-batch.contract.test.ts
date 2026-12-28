import { describe, expect, test } from "bun:test";
import { Option } from "@lambe/kernel/option";
import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import { language } from "@lambe/translation/domain/testing/language";
import { batchRequestOf } from "../../application/dto/translate-batch.dto";
import {
  translateBatchResponseSchema,
  translateMessage,
  translateMessageSchema,
  workerMessageSchema,
} from "./translate-batch.contract";

const request: BatchRequest = {
  segments: [{ id: "0", markup: "Fork a <g1>repo</g1>" }],
  source: Option.some(language("en")),
  target: language("pt-BR"),
  brief: {
    kind: "page",
    host: "docs.github.com",
    url: "https://docs.github.com/fork-a-repo",
    title: "Fork a repo",
    description: "",
    headings: ["Forking"],
    sourceLanguage: Option.some(language("en")),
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
    expect(restored.brief).toEqual(request.brief);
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

  test("error_response_keeps_code_message_and_params", () => {
    const error: ProviderError = {
      code: "PROVIDER_FORBIDDEN_ORIGIN",
      message: "Set OLLAMA_ORIGINS.",
      params: { model: "qwen3:8b" },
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

  test("a_withdrawn_draft_crosses_the_port", () => {
    const message = { type: "draft", requestId: "1", draft: { id: "0", status: "withdrawn" } };

    expect(workerMessageSchema.safeParse(message).success).toBe(true);
  });
});
