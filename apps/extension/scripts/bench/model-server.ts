import { encodeBatch } from "@lambe/translation/domain/batch/batch-format";
import { z } from "zod/mini";
import type { PageTexts } from "./page-probe";

const SHORT_SEGMENT = 12;

const CHARS_PER_TOKEN = 4;

const TOKENS_PER_CHUNK = 4;

const MARKER = "¤";

const ENTITY_OR_WORD = /&\w+;|\p{L}+/gu;

const TAG = /(<\/?[gx]\d+\/?>)/;

const PROMPT_BODY = "\n\n\n";

const NUMBERED_LINE = /^\[\d+\] (.*)$/gm;

export interface FakeTiming {
  latencyMs: number;
  tokensPerSecond: number;
  slots: number;
}

export type ModelBackend = ({ kind: "fake" } & FakeTiming) | { kind: "ollama"; url: string };

interface SegmentTotals {
  segments: number;
  short: number;
}

export interface ModelTotals extends SegmentTotals {
  requests: number;
}

const chatSchema = z.object({ messages: z.array(z.object({ content: z.string() })) });

export function promptSegments(prompt: string): string[] {
  const body = prompt.slice(prompt.lastIndexOf(PROMPT_BODY) + PROMPT_BODY.length);

  const numbered = [...body.matchAll(NUMBERED_LINE)].map(([, markup = ""]) => markup);

  return numbered.length > 0 ? numbered : [body];
}

function marked(run: string): string {
  return run.replaceAll(ENTITY_OR_WORD, (part) =>
    part.startsWith("&") ? part : `${part}${MARKER}`,
  );
}

export function fakeReply(segments: string[]): string {
  return encodeBatch(
    segments.map((markup, index) => ({
      n: index + 1,
      markup: markup
        .split(TAG)
        .map((part) => (TAG.test(part) ? part : marked(part)))
        .join(""),
    })),
  );
}

function withoutTags(markup: string): string {
  return markup.replaceAll(new RegExp(TAG, "g"), "");
}

function visibleLength(markup: string): number {
  return withoutTags(markup).replaceAll(/&\w+;/g, "_").trim().length;
}

export function segmentTotals(segments: string[]): SegmentTotals {
  return {
    segments: segments.length,
    short: segments.filter((markup) => visibleLength(markup) < SHORT_SEGMENT).length,
  };
}

const plain = (text: string): string =>
  text
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&")
    .replaceAll(/\s+/g, " ")
    .trim();

export interface RequestLevels {
  main: number;
  side: number;
  menu: number;
}

export function requestLevels(requests: string[][], texts: PageTexts): RequestLevels {
  const main = texts.main.map(plain);
  const mainTexts = new Set(main);
  const menuTexts = new Set(texts.menus.map(plain));
  const wholeMain = main.join("\n");
  const levels: RequestLevels = { main: 0, side: 0, menu: 0 };

  const levelOf = (markup: string): keyof RequestLevels => {
    const text = plain(withoutTags(markup));

    if (mainTexts.has(text)) return "main";

    if (menuTexts.has(text)) return "menu";

    return text.length >= SHORT_SEGMENT && wholeMain.includes(text) ? "main" : "side";
  };

  for (const segments of requests) {
    const found = new Set(segments.map(levelOf));

    if (found.has("main")) levels.main += 1;
    else if (found.has("side")) levels.side += 1;
    else levels.menu += 1;
  }

  return levels;
}

export class ModelRecorder {
  private readonly received: string[][] = [];
  private requests = 0;
  private segments = 0;
  private short = 0;
  private active = 0;
  private lastActivity = Date.now();

  public constructor(private readonly failAt?: number) {}

  public receive(segments: string[]): { mustFail: boolean } {
    const totals = segmentTotals(segments);

    this.received.push(segments);
    this.requests += 1;
    this.segments += totals.segments;
    this.short += totals.short;
    this.lastActivity = Date.now();

    return { mustFail: this.requests === this.failAt };
  }

  public open(): () => void {
    let closed = false;

    this.active += 1;

    return () => {
      if (closed) return;

      closed = true;
      this.active -= 1;
      this.lastActivity = Date.now();
    };
  }

  public totals(): ModelTotals {
    return { requests: this.requests, segments: this.segments, short: this.short };
  }

  public sent(): string[][] {
    return [...this.received];
  }

  public quietFor(ms: number): boolean {
    return this.active === 0 && Date.now() - this.lastActivity >= ms;
  }
}

class Slots {
  private busy = 0;
  private readonly waiting: Array<() => void> = [];

  public constructor(private readonly size: number) {}

  public acquire(): Promise<void> {
    if (this.busy < this.size) {
      this.busy += 1;

      return Promise.resolve();
    }

    return new Promise((resolve) => this.waiting.push(resolve));
  }

  public release(): void {
    const next = this.waiting.shift();

    if (next) next();
    else this.busy -= 1;
  }
}

function chunkLine(content: string, done: boolean): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify({ message: { content }, done })}\n`);
}

function chunksOf(text: string): string[] {
  const size = TOKENS_PER_CHUNK * CHARS_PER_TOKEN;

  return Array.from({ length: Math.ceil(text.length / size) }, (_, index) =>
    text.slice(index * size, (index + 1) * size),
  );
}

function fakeStream(reply: string, timing: FakeTiming, slots: Slots, close: () => void): Response {
  let cancelled = false;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      await slots.acquire();

      try {
        if (cancelled) return;

        await Bun.sleep(timing.latencyMs);

        for (const chunk of chunksOf(reply)) {
          if (cancelled) return;

          await Bun.sleep((TOKENS_PER_CHUNK / timing.tokensPerSecond) * 1000);

          if (!cancelled) controller.enqueue(chunkLine(chunk, false));
        }

        if (cancelled) return;

        controller.enqueue(chunkLine("", true));
        controller.close();
      } finally {
        slots.release();
        close();
      }
    },
    cancel() {
      cancelled = true;
      close();
    },
  });

  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson" } });
}

async function relayed(url: string, body: string, close: () => void): Promise<Response> {
  const upstream = await fetch(`${url}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  }).catch((cause: unknown) => {
    close();

    throw cause;
  });

  const relay = new TransformStream<Uint8Array, Uint8Array>();

  void upstream.body
    ?.pipeTo(relay.writable)
    .catch(() => undefined)
    .finally(close);

  if (!upstream.body) close();

  return new Response(upstream.body ? relay.readable : null, {
    status: upstream.status,
    headers: { "Content-Type": "application/x-ndjson" },
  });
}

export function modelApi(backend: ModelBackend, model: string) {
  const slots = new Slots(backend.kind === "fake" ? backend.slots : 1);

  return async (request: Request, recorder: ModelRecorder): Promise<Response | undefined> => {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/tags") return Response.json({ models: [{ name: model }] });

    if (pathname === "/api/show") return Response.json({});

    if (pathname !== "/api/chat") return undefined;

    const body = await request.text();
    const content = chatSchema.parse(JSON.parse(body)).messages.at(-1)?.content ?? "";
    const segments = promptSegments(content);

    if (recorder.receive(segments).mustFail) {
      return Response.json({ error: "Bench failure on purpose." }, { status: 500 });
    }

    const close = recorder.open();

    if (backend.kind === "ollama") return relayed(backend.url, body, close);

    return fakeStream(fakeReply(segments), backend, slots, close);
  };
}
