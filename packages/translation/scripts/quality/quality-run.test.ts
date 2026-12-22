import { describe, expect, test } from "bun:test";
import { Result } from "@lambe/kernel/result";
import type { TranslationProvider } from "../../src/application/ports/translation-provider";
import { modelProfileOf } from "../../src/domain/prompt/model-profile";
import { providerError } from "../../src/domain/provider/provider-error";
import { runQualitySet } from "./quality-run";
import { qualitySetSchema } from "./quality-set";

const set = qualitySetSchema.parse({
  source: "en",
  target: "fr",
  pages: [
    {
      host: "a.example",
      title: "A",
      description: "A",
      headings: [],
      segments: [
        { id: "plain", markup: "The bread is ready." },
        { id: "tagged", markup: "Read <g1>the guide</g1> now.", tags: ["link"] },
        { id: "stuck", markup: "Open <g1>the oven</g1> now.", tags: ["link"] },
      ],
    },
  ],
});

const model = "translategemma:12b";

const stats = { loadMs: 0, promptMs: 0, outputMs: 0, totalMs: 0 };

function providerWith(replies: string[], tokens: number): TranslationProvider {
  const left = [...replies];

  return {
    id: "ollama",
    model,
    chat: async (_messages, { onStats }) => {
      onStats?.({ ...stats, promptTokens: tokens * 10, outputTokens: tokens });

      return Result.ok({ text: left.shift() ?? "", isCut: false });
    },
  };
}

const run = (provider: TranslationProvider) =>
  runQualitySet(set, { provider, profile: modelProfileOf(model), now: () => 0 });

const REPLIES = [
  "[1] Le pain est prêt.\n[2] Lisez le guide.\n[3] Ouvrez le four.",
  "Lisez <g1>le guide</g1>.",
  "Ouvrez le four maintenant.",
];

describe("runQualitySet", () => {
  test("keeps_the_first_reply_the_final_one_and_the_requests_of_each_segment", async () => {
    const { segments, requests, tokens } = (await run(providerWith(REPLIES, 5))).getValue();

    expect(
      segments.map(({ first, final, failure, measures }) => ({
        first,
        final,
        failure,
        asked: measures.requests,
        fallback: measures.fallback,
      })),
    ).toEqual([
      {
        first: "Le pain est prêt.",
        final: "Le pain est prêt.",
        failure: null,
        asked: 1,
        fallback: false,
      },
      {
        first: "Lisez le guide.",
        final: "Lisez <g1>le guide</g1>.",
        failure: null,
        asked: 2,
        fallback: false,
      },
      {
        first: "Ouvrez le four.",
        final: null,
        failure: "PLACEHOLDER_LOST",
        asked: 2,
        fallback: true,
      },
    ]);
    expect(requests).toBe(3);
    expect(tokens).toEqual({ prompt: 150, output: 15 });
  });

  test("tokens_are_unknown_when_the_provider_counts_none", async () => {
    expect((await run(providerWith(REPLIES, 0))).getValue().tokens).toBeNull();
  });

  test("a_provider_error_stops_the_run", async () => {
    const down = providerError("PROVIDER_UNREACHABLE", "down");
    const provider: TranslationProvider = {
      id: "ollama",
      model,
      chat: async () => Result.fail(down),
    };

    expect((await run(provider)).getError()).toBe(down);
  });
});
