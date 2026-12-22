import { z } from "zod";

const messageSchema = z.object({
  id: z.number().optional(),
  method: z.string().optional(),
  params: z.unknown().optional(),
  sessionId: z.string().optional(),
  result: z.unknown().optional(),
  error: z.object({ message: z.string() }).optional(),
});

const evaluationSchema = z.object({
  result: z.object({ value: z.unknown().optional() }),
  exceptionDetails: z
    .object({
      text: z.string(),
      exception: z.object({ description: z.string() }).optional(),
    })
    .optional(),
});

interface Waiting {
  resolve: (result: unknown) => void;
  reject: (cause: Error) => void;
}

export class Cdp {
  private nextId = 0;
  private readonly waiting = new Map<number, Waiting>();
  private readonly events = new Map<string, () => void>();
  private readonly listeners = new Map<string, (params: unknown) => void>();

  private constructor(private readonly socket: WebSocket) {
    socket.addEventListener("message", (event) => this.receive(String(event.data)));
  }

  public static connect(url: string): Promise<Cdp> {
    const socket = new WebSocket(url);

    return new Promise((resolve, reject) => {
      socket.addEventListener("open", () => resolve(new Cdp(socket)), { once: true });
      socket.addEventListener("error", () => reject(new Error(`Cannot reach ${url}.`)), {
        once: true,
      });
    });
  }

  public send(method: string, params: object = {}, sessionId?: string): Promise<unknown> {
    this.nextId += 1;

    const id = this.nextId;

    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }

  public once(method: string, sessionId: string): Promise<void> {
    return new Promise((resolve) => this.events.set(`${sessionId} ${method}`, resolve));
  }

  public on(method: string, sessionId: string, listener: (params: unknown) => void): void {
    this.listeners.set(`${sessionId} ${method}`, listener);
  }

  public async evaluate(sessionId: string, expression: string): Promise<unknown> {
    const reply = await this.send(
      "Runtime.evaluate",
      { expression, awaitPromise: true, returnByValue: true },
      sessionId,
    );
    const { result, exceptionDetails } = evaluationSchema.parse(reply);

    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    }

    return result.value;
  }

  public close(): void {
    this.socket.close();
  }

  private receive(data: string): void {
    const message = messageSchema.parse(JSON.parse(data));

    if (message.id === undefined) {
      const key = `${message.sessionId} ${message.method}`;

      this.listeners.get(key)?.(message.params);
      this.events.get(key)?.();
      this.events.delete(key);

      return;
    }

    const waiting = this.waiting.get(message.id);

    this.waiting.delete(message.id);

    if (message.error) waiting?.reject(new Error(message.error.message));
    else waiting?.resolve(message.result);
  }
}
