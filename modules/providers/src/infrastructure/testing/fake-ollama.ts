import { z } from "zod/mini";

const requestSchema = z.object({
  model: z.string(),
  messages: z.array(z.unknown()),
  keep_alive: z.string(),
  options: z.object({ num_ctx: z.number() }),
});

interface Running {
  contextTokens: number;
  expiresAt: number;
}

export function fakeOllama(now: () => number) {
  const running = new Map<string, Running>();
  const deadlines: string[] = [];
  const state = {
    loads: 0,
    down: false,
    release: Promise.resolve(),
    onList: (): void => undefined,
  };

  const list = (): Response => {
    const models = [...running].map(([name, { contextTokens, expiresAt }]) => ({
      name,
      expires_at: new Date(expiresAt).toISOString(),
      context_length: contextTokens,
    }));

    state.onList();

    return Response.json({ models });
  };

  const chat = async (body: unknown): Promise<Response> => {
    const request = requestSchema.parse(JSON.parse(String(body)));

    if (request.keep_alive === "0s") await state.release;

    const known = running.get(request.model);
    const contextTokens = request.options.num_ctx;

    if (known?.contextTokens !== contextTokens) state.loads += 1;

    if (request.messages.length === 0) deadlines.push(`${request.model} ${request.keep_alive}`);

    running.set(request.model, {
      contextTokens,
      expiresAt: now() + Number.parseInt(request.keep_alive, 10) * 1000,
    });

    return Response.json({ message: { content: "[1] Bonjour" }, done: true });
  };

  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (state.down) throw new TypeError("fetch failed");

    return String(input).endsWith("/api/ps") ? list() : chat(init?.body);
  };

  return { fetch, running, deadlines, state };
}
