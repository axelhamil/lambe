import { TranslateBatchUseCase } from "@lambe/batches/application/use-cases/translate-batch.use-case";
import { CutStreak } from "@lambe/batches/domain/attempt/cut-streak";
import { decodeBatch, decodeStreamedBatch } from "@lambe/batches/domain/piece/batch-format";
import { DEFAULT_GUIDELINES } from "@lambe/batches/domain/prompt/guidelines";
import type { ModelProfile } from "@lambe/batches/domain/prompt/model-profile";
import type { PromptAdapter } from "@lambe/batches/domain/prompt/prompt-adapter";
import { sha256Hasher } from "@lambe/batches/infrastructure/hashing/sha256-hasher";
import { toBatchRequestDto } from "@lambe/batches/infrastructure/messaging/translate-batch.contract";
import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type {
  ChatReply,
  GenerationStats,
  TranslationProvider,
} from "@lambe/translation/application/ports/translation-provider";
import type { ChatMessage } from "@lambe/translation/domain/contract/chat-message";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import { measureSegment, sentMarkupOf } from "./measures";
import type { QualityPage, QualitySegment, QualitySet } from "./quality-set";
import type { ReportedSegment, RunFigures } from "./report";

const SEGMENTS_PER_BATCH = 8;

export interface QualityRunDeps {
  provider: TranslationProvider;
  profile: ModelProfile;
  now: () => number;
}

export interface QualityRun extends RunFigures {
  segments: ReportedSegment[];
}

interface Asked {
  requests: number;
  first: string | null;
}

function decoded({ text, isCut }: ChatReply, sources: string[]): Map<number, string> {
  return isCut ? decodeStreamedBatch(text, sources) : decodeBatch(text, sources);
}

class RequestRecorder {
  private readonly asked = new Map<string, Asked>();
  private readonly sources = new WeakMap<ChatMessage[], string[]>();
  private requests = 0;
  private promptTokens = 0;
  private outputTokens = 0;

  public prompt(inner: PromptAdapter): PromptAdapter {
    return {
      overheadTokens: (context) => inner.overheadTokens(context),
      build: (input) => {
        const messages = inner.build(input);

        this.sources.set(
          messages,
          input.segments.map(({ markup }) => markup),
        );

        return messages;
      },
    };
  }

  public provider(inner: TranslationProvider): TranslationProvider {
    return {
      id: inner.id,
      model: inner.model,
      chat: async (messages, options) => {
        const reply = await inner.chat(messages, {
          ...options,
          onStats: (stats) => this.count(stats),
        });

        this.requests += 1;

        if (reply.isSuccess) this.record(this.sources.get(messages) ?? [], reply.getValue());

        return reply;
      },
    };
  }

  public answerOf(markup: string): Asked {
    return this.asked.get(sentMarkupOf(markup)) ?? { requests: 0, first: null };
  }

  public figures(): Omit<RunFigures, "durationMs"> {
    const { requests, promptTokens, outputTokens } = this;
    const known = promptTokens + outputTokens > 0;

    return { requests, tokens: known ? { prompt: promptTokens, output: outputTokens } : null };
  }

  private count({ promptTokens, outputTokens }: GenerationStats): void {
    this.promptTokens += promptTokens;
    this.outputTokens += outputTokens;
  }

  private record(sources: string[], reply: ChatReply): void {
    const answers = decoded(reply, sources);

    sources.forEach((source, index) => {
      const before = this.asked.get(source);
      const first = before === undefined ? (answers.get(index + 1) ?? null) : before.first;

      this.asked.set(source, { requests: (before?.requests ?? 0) + 1, first });
    });
  }
}

function briefOf({ host, title, description, headings }: QualityPage, set: QualitySet): PageBrief {
  return {
    kind: "page",
    host,
    url: `https://${host}/`,
    title,
    description,
    headings,
    sourceLanguage: Option.some(set.source),
  };
}

function reportedSegment(
  segment: QualitySegment,
  outcome: SegmentOutcome | undefined,
  { requests, first }: Asked,
  set: QualitySet,
): ReportedSegment {
  const final = outcome?.status === "translated" ? outcome.markup : null;
  const failure = outcome?.status === "failed" ? outcome.code : null;

  return {
    id: segment.id,
    source: segment.markup,
    first,
    final,
    failure,
    measures: measureSegment(segment, { requests, first, final }, set.target),
  };
}

export async function runQualitySet(
  set: QualitySet,
  { provider, profile, now }: QualityRunDeps,
): Promise<Result<QualityRun, ProviderError>> {
  const recorder = new RequestRecorder();
  const translateBatch = new TranslateBatchUseCase({
    provider: recorder.provider(provider),
    cache: { getMany: async () => new Map(), setMany: async () => undefined },
    hasher: sha256Hasher,
    prompt: recorder.prompt(profile.prompt),
    cuts: new CutStreak(),
    contextTokens: profile.contextTokens,
    maxSegmentsPerBatch: SEGMENTS_PER_BATCH,
    guidelines: DEFAULT_GUIDELINES,
    glossary: set.glossary.map((entry) => ({ ...entry, target: set.target.value })),
  });
  const segments: ReportedSegment[] = [];
  const startedAt = now();

  for (const page of set.pages) {
    const translated = await translateBatch.execute(
      toBatchRequestDto({
        segments: page.segments.map(({ id, markup }) => ({ id, markup })),
        source: Option.some(set.source),
        target: set.target,
        brief: briefOf(page, set),
        cachePolicy: "refresh",
        surroundings: page.surroundings,
      }),
    );

    if (translated.isFailure) return Result.fail(translated.getError());

    const outcomes = new Map(translated.getValue().map((outcome) => [outcome.id, outcome]));

    for (const segment of page.segments) {
      const asked = recorder.answerOf(segment.markup);

      segments.push(reportedSegment(segment, outcomes.get(segment.id), asked, set));
    }
  }

  return Result.ok({
    ...recorder.figures(),
    durationMs: Math.round(now() - startedAt),
    segments,
  });
}
