import type { TranslationProvider } from "@lambe/translation/application/ports/translation-provider";

export interface ReplyQueueDeps {
  provider: TranslationProvider;
  contextTokens: number;
}

interface ReplySpan {
  first: number;
  last: number;
}

const MAX_REPLY_TOKENS = 24;

const MIN_REPLY_PIECES = 12;

const SAMPLES = [
  "Translate into French: The old lighthouse keeper climbed the stairs every evening to light the lamp before the boats came home.",
  "Translate into French: In the morning the baker opened the shop, swept the floor and put the warm bread in the window.",
];

const endsBefore = (one: ReplySpan, other: ReplySpan): boolean => one.last < other.first;

export class ReplyQueueService {
  public constructor(private readonly deps: ReplyQueueDeps) {}

  public async answersOneByOne(signal?: AbortSignal): Promise<boolean> {
    return (await this.seesQueue(signal)) && (await this.seesQueue(signal));
  }

  private async seesQueue(signal: AbortSignal | undefined): Promise<boolean> {
    let received = 0;
    const nextPosition = (): number => received++;

    const spans = await Promise.all(
      SAMPLES.map((content) => this.spanOf(content, nextPosition, signal)),
    );
    const [one, other] = spans.flatMap((span) => span ?? []);

    if (one === undefined || other === undefined) return false;

    return endsBefore(one, other) || endsBefore(other, one);
  }

  private async spanOf(
    content: string,
    nextPosition: () => number,
    signal: AbortSignal | undefined,
  ): Promise<ReplySpan | undefined> {
    const positions: number[] = [];
    const reply = await this.deps.provider.chat([{ role: "user", content }], {
      contextTokens: this.deps.contextTokens,
      maxOutputTokens: MAX_REPLY_TOKENS,
      onText: () => positions.push(nextPosition()),
      signal,
    });
    const first = positions[0];
    const last = positions.at(-1);

    if (reply.isFailure || first === undefined || last === undefined) return undefined;

    return positions.length < MIN_REPLY_PIECES ? undefined : { first, last };
  }
}
