import { Result } from "@lambe/kernel/result";
import type { ChatReply } from "@lambe/translation/application/ports/translation-provider";
import {
  type ProviderError,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import {
  abortable,
  type IdleTimer,
  isAbort,
  type ProviderRequest,
  reasonOf,
  send,
  withDeadline,
} from "./provider-request";

export type ChatResult = Result<ChatReply, ProviderError>;

export interface LineDecoder {
  push(line: string): Result<void, ProviderError>;
  isDone(): boolean;
  result(): ChatResult;
}

interface StreamRequest extends ProviderRequest {
  decoder: LineDecoder;
}

async function accumulate(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  idle: IdleTimer,
  signal: AbortSignal,
  decoder: LineDecoder,
): Promise<{ result: ChatResult; done: boolean }> {
  const text = new TextDecoder();
  let buffer = "";

  for (;;) {
    const { done, value } = await abortable(reader.read(), signal);

    idle.reset();
    buffer += done ? text.decode() : text.decode(value, { stream: true });

    const lines = buffer.split("\n");

    buffer = done ? "" : (lines.pop() ?? "");

    for (const line of lines) {
      const pushed = decoder.push(line);

      if (pushed.isFailure) return { result: Result.fail(pushed.getError()), done };
    }

    if (decoder.isDone() || done) return { result: decoder.result(), done };
  }
}

async function readStream(
  response: Response,
  idle: IdleTimer,
  signal: AbortSignal,
  { decoder, failures }: StreamRequest,
): Promise<ChatResult> {
  if (response.body === null) {
    return Result.fail(
      providerError("PROVIDER_BAD_RESPONSE", `${failures.name} sent an empty body.`),
    );
  }

  const reader = response.body.getReader();

  try {
    const streamed = await accumulate(reader, idle, signal, decoder);

    if (!streamed.done) void reader.cancel().catch(() => undefined);

    return streamed.result;
  } catch (error) {
    void reader.cancel().catch(() => undefined);

    if (isAbort(error)) return Result.fail(failures.timeout());

    return Result.fail(
      providerError(
        "PROVIDER_BAD_RESPONSE",
        `${failures.name} sent an unreadable body: ${reasonOf(error)}`,
      ),
    );
  }
}

export function streamChat(request: StreamRequest): Promise<ChatResult> {
  return withDeadline(request.timeoutMs, request.signal, async (idle, signal) => {
    const sent = await send(request, signal, "chat");

    if (sent.isFailure) return Result.fail(sent.getError());

    idle.reset();

    return readStream(sent.getValue(), idle, signal, request);
  });
}
