import { Result } from "@lambe/kernel/result";
import type { BatchRequest } from "../../domain/contract/batch-request";
import type { SegmentOutcome } from "../../domain/contract/segment";
import type { BatchTranslateOptions, BatchTranslator } from "../ports/batch-translator";

export type Translate = BatchTranslator["translate"];

type Answer = Awaited<ReturnType<Translate>>;

export interface ControlledCall {
  request: BatchRequest;
  options: BatchTranslateOptions;
  finish: (answer: Answer) => void;
}

export const inFrench = (id: string, markup: string): SegmentOutcome => ({
  id,
  status: "translated",
  markup: `fr ${markup}`,
  fromCache: false,
});

export const frenchAnswer = ({ segments }: BatchRequest): Answer =>
  Result.ok(segments.map(({ id, markup }) => inFrench(id, markup)));

export const french: Translate = async (request) => frenchAnswer(request);

export const markupsOf = ({ segments }: BatchRequest): string[] =>
  segments.map(({ markup }) => markup);

export function controlledTranslator() {
  const calls: ControlledCall[] = [];
  const arrivals: Array<() => void> = [];
  const mode = { auto: false };

  const translate: Translate = (request, options = {}) =>
    new Promise((finish) => {
      calls.push({ request, options, finish });
      arrivals.shift()?.();

      if (mode.auto) finish(frenchAnswer(request));
    });

  const call = (index: number): ControlledCall => {
    const found = calls[index];

    if (found === undefined) throw new Error(`No call at ${index}.`);

    return found;
  };

  const sends = async (act: () => unknown, count = 1): Promise<void> => {
    const arrived = Array.from(
      { length: count },
      () => new Promise<void>((resolve) => arrivals.push(resolve)),
    );

    await act();
    await Promise.all(arrived);
  };

  const answer = (index: number): void => {
    const { request, finish } = call(index);

    finish(frenchAnswer(request));
  };

  const answerEverything = (): void => {
    mode.auto = true;
  };

  return { translate, calls, call, sends, answer, answerEverything };
}
