import { Result } from "@lambe/kernel/result";
import type { TranslationProvider } from "@lambe/translation/application/ports/translation-provider";
import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import type { ChatMessage } from "@lambe/translation/domain/contract/chat-message";
import {
  type ProviderError,
  requestCancelled,
} from "@lambe/translation/domain/contract/provider-error";
import { hasSurroundings } from "@lambe/translation/domain/contract/surroundings";
import { answerOf, type BatchAnswer } from "../../domain/answer/batch-answer";
import type { Attempt } from "../../domain/attempt/attempt";
import { entriesIn, type GlossaryEntry } from "../../domain/glossary/glossary";
import { markupsOf } from "../../domain/piece/piece";
import {
  type PromptAdapter,
  type PromptContext,
  shorteningTokens,
} from "../../domain/prompt/prompt-adapter";
import type { BatchScope } from "./batch-scope";
import { ReplyStream } from "./reply-stream";

export class TranslationModel {
  public constructor(
    private readonly provider: TranslationProvider,
    private readonly prompt: PromptAdapter,
    private readonly guidelines: string,
  ) {}

  public overheadTokens(request: BatchRequest, glossary: GlossaryEntry[]): number {
    const markups = request.segments.map(({ markup }) => markup);
    const overhead = this.prompt.overheadTokens(
      this.contextOf(request, entriesIn(glossary, markups)),
    );

    return request.segments.reduce(
      (sum, { shortening }) => sum + (shortening ? shorteningTokens(shortening) : 0),
      overhead,
    );
  }

  public async ask(
    attempt: Attempt,
    scope: BatchScope,
  ): Promise<Result<BatchAnswer, ProviderError>> {
    if (scope.signal?.aborted) return Result.fail(requestCancelled());

    const terms = entriesIn(scope.glossary, markupsOf(attempt.pieces));

    this.leaveUncachedWithoutTheirTerms(attempt, terms, scope);

    const reply = await this.provider.chat(this.messagesFor(attempt, terms, scope), {
      contextTokens: scope.limits.contextTokens,
      maxOutputTokens: attempt.outputTokens,
      signal: scope.signal,
      onText: this.listenerFor(attempt, scope),
    });

    return reply.map((written) => {
      const answer = answerOf(attempt.pieces, written);

      this.withdrawFailedDrafts(answer, scope);

      return answer;
    });
  }

  private leaveUncachedWithoutTheirTerms(
    { pieces }: Attempt,
    asked: GlossaryEntry[],
    { glossary, assembly }: BatchScope,
  ): void {
    for (const { group, markup } of pieces) {
      const lacksTerm = entriesIn(glossary, [markup]).some((entry) => !asked.includes(entry));

      if (lacksTerm) assembly.leaveUncached(group);
    }
  }

  private messagesFor(
    { pieces, stage, form }: Attempt,
    terms: GlossaryEntry[],
    { request }: BatchScope,
  ): ChatMessage[] {
    const context = this.contextOf(request, terms);

    return this.prompt.build({
      ...context,
      surroundings: stage === "repair" ? undefined : context.surroundings,
      segments: pieces.map(({ markup, shortening }, index) => ({
        n: index + 1,
        markup,
        shortening,
      })),
      form,
    });
  }

  private contextOf(
    { source, target, brief, surroundings }: BatchRequest,
    glossary: GlossaryEntry[],
  ): PromptContext {
    return { source, target, brief, guidelines: this.guidelines, glossary, surroundings };
  }

  private listenerFor(
    { pieces, stage }: Attempt,
    { request, assembly, wantsDrafts }: BatchScope,
  ): (delta: string) => void {
    if (stage === "repair") return () => undefined;

    const mayLeak = hasSurroundings(request.surroundings);
    const showsDrafts = wantsDrafts && stage === "batch" && !mayLeak;
    const stream = new ReplyStream(pieces, assembly, { mayLeak, showsDrafts });

    return (delta) => stream.receive(delta);
  }

  private withdrawFailedDrafts({ readings }: BatchAnswer, { assembly }: BatchScope): void {
    for (const [piece, reading] of readings) if (reading.isFailure) assembly.withdraw(piece);
  }
}
