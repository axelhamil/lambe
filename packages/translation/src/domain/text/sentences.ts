import { appendNode, type InlineNode } from "./inline-node";

const sentenceSegmenter = new Intl.Segmenter(undefined, { granularity: "sentence" });

const OBJECT_REPLACEMENT = "￼";

const SENTENCE_GAP = /(?:\s|[。！？])$/u;

const SHORT_FORM_END = /(?<!\p{L})(?:\p{Lu}|Jr|Sr|St|Dr|Mr|Mrs|Ms|Prof|No|vs|ca|cf|c|r)\.\s+$/u;

const ERA_END = /(?:J\.-|(?<!\p{L})[ad]\.)C\.\s+$/u;

const endsWithShortForm = (text: string): boolean =>
  SHORT_FORM_END.test(text) && !ERA_END.test(text);

export function textSentences(text: string): string[] {
  const sentences: string[] = [];

  for (const { segment } of sentenceSegmenter.segment(text)) {
    const previous = sentences.at(-1);

    if (previous === undefined || !endsWithShortForm(previous)) sentences.push(segment);
    else sentences[sentences.length - 1] = previous + segment;
  }

  return sentences;
}

function projectionOf(node: InlineNode): string {
  if (node.kind === "text") return node.text;

  if (node.kind === "atom") return OBJECT_REPLACEMENT;

  return node.children.map(projectionOf).join("");
}

export function isGluedAtom(nodes: InlineNode[], index: number): boolean {
  const previous = nodes[index - 1];

  if (nodes[index]?.kind !== "atom" || previous === undefined) return false;

  return previous.kind === "text"
    ? /\S$/u.test(previous.text)
    : previous.kind === "group" || isGluedAtom(nodes, index - 1);
}

function cutOffsets(nodes: InlineNode[]): Map<number, number[]> {
  const projection = nodes.map((node, index) =>
    isGluedAtom(nodes, index) ? "" : projectionOf(node),
  );
  const starts = projection.map((_, index) =>
    projection.slice(0, index).reduce((length, text) => length + text.length, 0),
  );
  const cuts = new Map<number, number[]>();
  let boundary = 0;

  for (const sentence of textSentences(projection.join(""))) {
    boundary += sentence.length;

    const index = starts.findLastIndex((start) => start < boundary);
    const node = nodes[index];
    const start = starts[index] ?? 0;
    const local = boundary - start;

    if (node?.kind !== "text" || !SENTENCE_GAP.test(node.text.slice(0, local))) continue;

    if (local === node.text.length && index === nodes.length - 1) continue;

    cuts.set(index, [...(cuts.get(index) ?? []), local]);
  }

  return cuts;
}

export function sentencesOf(nodes: InlineNode[]): InlineNode[][] {
  const cuts = cutOffsets(nodes);
  const chunks: InlineNode[][] = [];
  let current: InlineNode[] = [];

  nodes.forEach((node, index) => {
    if (node.kind !== "text") {
      current.push(node);
      return;
    }

    let from = 0;

    for (const offset of cuts.get(index) ?? []) {
      current = appendNode(current, { kind: "text", text: node.text.slice(from, offset) });
      chunks.push(current);
      current = [];
      from = offset;
    }

    if (from < node.text.length) {
      current = appendNode(current, { kind: "text", text: node.text.slice(from) });
    }
  });

  if (current.length > 0) chunks.push(current);

  return chunks;
}
