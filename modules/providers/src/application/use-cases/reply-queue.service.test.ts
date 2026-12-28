import { describe, expect, mock, test } from "bun:test";
import { Result } from "@lambe/kernel/result";
import type {
  ChatReply,
  TranslationProvider,
} from "@lambe/translation/application/ports/translation-provider";
import { providerError } from "@lambe/translation/domain/contract/provider-error";
import { ReplyQueueService } from "./reply-queue.service";

type Say = (delta: string) => void;

type Server = (says: Say[]) => void;

const WORDS = 14;

const sayAll = (say: Say, words: number): void => {
  for (let word = 0; word < words; word += 1) say("mot ");
};

const inTurn =
  (words = WORDS): Server =>
  (says) => {
    for (const say of says) sayAll(say, words);
  };

const together: Server = (says) => {
  for (let word = 0; word < WORDS; word += 1) for (const say of says) say("mot ");
};

function serviceFor(...rounds: Server[]) {
  let waiting: Array<{ say: Say; end: () => void }> = [];

  const chat = mock<TranslationProvider["chat"]>(
    (_messages, { onText }) =>
      new Promise((resolve) => {
        const reply: Result<ChatReply, never> = Result.ok({ text: "mot", isCut: true });

        waiting.push({ say: (delta) => onText?.(delta), end: () => resolve(reply) });

        if (waiting.length < 2) return;

        const pair = waiting;

        waiting = [];
        rounds.shift()?.(pair.map(({ say }) => say));
        for (const { end } of pair) end();
      }),
  );

  const service = new ReplyQueueService({
    provider: { id: "ollama", model: "gemma3", chat },
    contextTokens: 2048,
  });

  return { service, chat };
}

describe("ReplyQueueService", () => {
  test("a_server_that_starts_a_reply_only_after_the_other_ended_answers_one_by_one", async () => {
    const { service, chat } = serviceFor(inTurn(), inTurn());

    expect(await service.answersOneByOne()).toBe(true);
    expect(chat).toHaveBeenCalledTimes(4);
  });

  test("replies_that_overlap_are_enough_to_clear_the_server", async () => {
    const { service, chat } = serviceFor(together);

    expect(await service.answersOneByOne()).toBe(false);
    expect(chat).toHaveBeenCalledTimes(2);
  });

  test("a_queue_seen_once_is_not_trusted", async () => {
    const { service } = serviceFor(inTurn(), together);

    expect(await service.answersOneByOne()).toBe(false);
  });

  test("replies_too_short_to_overlap_prove_nothing", async () => {
    const { service } = serviceFor(inTurn(3), inTurn(3));

    expect(await service.answersOneByOne()).toBe(false);
  });

  test("a_failed_reply_proves_nothing", async () => {
    const chat: TranslationProvider["chat"] = async () =>
      Result.fail(providerError("PROVIDER_TIMEOUT", "Too slow."));
    const service = new ReplyQueueService({
      provider: { id: "ollama", model: "gemma3", chat },
      contextTokens: 2048,
    });

    expect(await service.answersOneByOne()).toBe(false);
  });
});
