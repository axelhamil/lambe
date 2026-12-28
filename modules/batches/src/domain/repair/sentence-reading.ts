import type { Result } from "@lambe/kernel/result";
import { restoreEmptyGroups } from "@lambe/translation/domain/text/empty-groups";
import { appendNode, type InlineNode } from "@lambe/translation/domain/text/inline-node";
import type { MarkupError } from "@lambe/translation/domain/text/markup";
import { isGluedAtom, sentencesOf } from "@lambe/translation/domain/text/sentences";
import { withoutAddedStop } from "./added-stop";
import { keepNoBreakEdges } from "./no-break-edges";
import { type Terms, textOf } from "./settling";
import { type Settled, settleAgainstSource } from "./structure-check";

interface ReadSentence {
  source: InlineNode[];
  written: InlineNode[] | undefined;
  settled: Settled | undefined;
  isFinal: boolean;
}

export interface Reading {
  written: InlineNode[];
  nodes: InlineNode[];
  flaws: number;
  sentences: ReadSentence[];
}

export interface Learnt {
  terms: Terms;
  sentences: ReadonlyMap<InlineNode[], InlineNode[]>;
}

const EDGES = /^(\s*)[\s\S]*?(\s*)$/u;

function edgesOf(nodes: InlineNode[]): { before: string; after: string } {
  const first = nodes[0];
  const last = nodes.at(-1);

  return {
    before: (first?.kind === "text" && EDGES.exec(first.text)?.[1]) || "",
    after: (last?.kind === "text" && EDGES.exec(last.text)?.[2]) || "",
  };
}

function withTextAt(
  nodes: InlineNode[],
  at: number,
  change: (text: string) => string,
): InlineNode[] {
  return nodes.flatMap((node, index): InlineNode[] => {
    if (node.kind !== "text" || index !== at) return [node];

    const text = change(node.text);

    return text === "" ? [] : [{ kind: "text", text }];
  });
}

const trimmedStart = (nodes: InlineNode[]): InlineNode[] =>
  withTextAt(nodes, 0, (text) => text.trimStart());

const trimmedEnd = (nodes: InlineNode[]): InlineNode[] =>
  withTextAt(nodes, nodes.length - 1, (text) => text.trimEnd());

const trimmed = (nodes: InlineNode[]): InlineNode[] => trimmedEnd(trimmedStart(nodes));

function withEdgesOf(model: InlineNode[], nodes: InlineNode[]): InlineNode[] {
  const { before, after } = edgesOf(model);
  const space = (text: string): InlineNode[] => (text === "" ? [] : [{ kind: "text", text }]);

  return [...space(before), ...trimmed(nodes), ...space(after)].reduce(appendNode, []);
}

function settleSentence(
  source: InlineNode[],
  written: InlineNode[],
  terms?: Terms,
): Result<Settled, MarkupError> {
  const core = trimmed(source);

  return settleAgainstSource(core, restoreEmptyGroups(core, trimmed(written)), terms).map(
    (settled) => ({ ...settled, nodes: withEdgesOf(written, settled.nodes) }),
  );
}

function settledOrNone(
  source: InlineNode[],
  written: InlineNode[] | undefined,
  terms?: Terms,
): Settled | undefined {
  if (written === undefined) return undefined;

  return settleSentence(source, written, terms).match<Settled | undefined>({
    ok: (settled) => settled,
    fail: () => undefined,
  });
}

function hasLastGroup(source: InlineNode[], translated: InlineNode[]): boolean {
  const last = source.at(-1);

  return (
    last?.kind !== "group" ||
    translated.some((node) => node.kind === "group" && node.key === last.key)
  );
}

function closeToSource(source: InlineNode[], translated: InlineNode[]): InlineNode[] {
  const isComplete = hasLastGroup(source, translated);

  return keepNoBreakEdges(source, isComplete ? withoutAddedStop(source, translated) : translated);
}

const UNSPACED_SCRIPT = /[\u3000-\u9fff\uff00-\uffef]/u;

function joinSentence(before: InlineNode[], sentence: InlineNode[]): InlineNode[] {
  const { after } = edgesOf(before);
  const gap = after + edgesOf(sentence).before;
  const left = textOf(before).trimEnd().at(-1);
  const right = textOf(sentence).trimStart().at(0);

  if (left === undefined || right === undefined)
    return [...before, ...sentence].reduce(appendNode, []);

  const isUnspaced = UNSPACED_SCRIPT.test(left) && UNSPACED_SCRIPT.test(right);
  const space: InlineNode = { kind: "text", text: isUnspaced ? "" : gap || " " };

  return [...trimmedEnd(before), space, ...trimmedStart(sentence)].reduce(appendNode, []);
}

const joined = (sentences: InlineNode[][]): InlineNode[] => sentences.reduce(joinSentence, []);

function joinedReading(
  source: InlineNode[],
  written: InlineNode[],
  sentences: ReadSentence[],
): Reading {
  const settled = sentences.flatMap((sentence) => sentence.settled ?? []);

  return {
    written,
    nodes: closeToSource(source, joined(settled.map(({ nodes }) => nodes))),
    flaws: settled.reduce((sum, { flaws }) => sum + flaws, sentences.length - settled.length),
    sentences,
  };
}

const SENTENCE_TERMINAL = /\p{Sentence_Terminal}/u;

function missingSentences(sources: InlineNode[][], answers: InlineNode[][]): number {
  if (!answers.some((answer) => SENTENCE_TERMINAL.test(textOf(answer)))) return 0;

  return Math.max(0, sources.length - answers.length);
}

export function readAnswer(
  source: InlineNode[],
  written: InlineNode[],
): Result<Reading, MarkupError> {
  const sources = sentencesOf(source);
  const answers = sentencesOf(written);

  return settleSentence(source, written).map((whole) => {
    const missing = missingSentences(sources, answers);

    if (missing > 0)
      return {
        written,
        nodes: closeToSource(source, whole.nodes),
        flaws: whole.flaws + missing,
        sentences: sources.map(unwritten),
      };

    if (sources.length === answers.length)
      return joinedReading(
        source,
        written,
        sources.map((sentence, index) => ({
          source: sentence,
          written: answers[index],
          settled: settledOrNone(sentence, answers[index]),
          isFinal: false,
        })),
      );

    return joinedReading(source, written, [{ source, written, settled: whole, isFinal: true }]);
  });
}

function unwritten(source: InlineNode[]): ReadSentence {
  return { source, written: undefined, settled: undefined, isFinal: false };
}

export function unreadAnswer(source: InlineNode[]): Reading {
  const sentences = sentencesOf(source).map(unwritten);

  return { written: [], nodes: [], flaws: sentences.length, sentences };
}

export function termsToAsk({ sentences }: Reading, known: Terms): string[] {
  return sentences
    .flatMap(({ settled }) => settled?.lostTerms ?? [])
    .filter((term) => !known.has(term));
}

export function sentencesToAsk({ sentences }: Reading, known: Terms): InlineNode[][] {
  return sentences
    .filter(({ settled, isFinal }) => {
      if (isFinal) return false;

      if (settled === undefined) return true;

      return settled.flaws > 0 && settled.lostTerms.every((term) => known.has(term));
    })
    .map(({ source }) => source);
}

function better(sentence: ReadSentence, { terms, sentences }: Learnt): ReadSentence {
  const { source } = sentence;
  const settled = settledOrNone(source, sentence.written, terms);
  const again = sentences.get(source);

  if (again === undefined) return { ...sentence, settled };

  const written = withEdgesOf(sentence.written ?? source, again);
  const redone = settledOrNone(source, written, terms);

  if (redone === undefined || (settled !== undefined && settled.flaws <= redone.flaws))
    return { ...sentence, settled, isFinal: true };

  return { source, written, settled: redone, isFinal: true };
}

export function mended(source: InlineNode[], reading: Reading, learnt: Learnt): Reading {
  const sentences = reading.sentences.map((sentence) => better(sentence, learnt));

  if (sentences.some(({ settled }) => settled === undefined)) return { ...reading, sentences };

  return joinedReading(source, reading.written, sentences);
}

export function isWhole({ flaws, sentences }: Reading): boolean {
  return flaws === 0 || sentences.every(({ settled }) => settled !== undefined);
}

export function withoutEndNotes(sentence: InlineNode[]): InlineNode[] {
  const nodes = trimmed(sentence);
  const last = nodes.length - 1;

  return isGluedAtom(nodes, last) ? withoutEndNotes(nodes.slice(0, last)) : nodes;
}
