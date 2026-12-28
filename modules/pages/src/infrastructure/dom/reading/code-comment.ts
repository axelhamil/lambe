import { splitCommentMarker } from "../../../domain/comment/comment-marker";
import { reflowLines } from "../../../domain/comment/comment-reflow";
import { flatClosest } from "../tree/flat-tree";
import { HARD_EXCLUDED_SELECTOR } from "../tree/protected-nodes";

export interface CommentAffix {
  prefix: string;
  suffix: string;
  separators: string[];
  lineLengths: number[];
}

const CODE_CONTAINER_SELECTOR = "pre, code";

const COMMENT_SELECTOR =
  '.pl-c, .hljs-comment, .token.comment, .cm-comment, .tok-comment, [class~="comment"]';

const ASCII_BLANK = /^[\t\n\f\r ]*$/;

export function commentAffix(value: string): { body: string; affix: CommentAffix } | undefined {
  const lines = value.split("\n").map(splitCommentMarker);
  const kept = lines.flatMap((line, index) => (ASCII_BLANK.test(line.body) ? [] : [index]));
  const first = kept[0];
  const last = kept[kept.length - 1];

  if (first === undefined || last === undefined) return undefined;

  const raw = value.split("\n");
  const head = raw
    .slice(0, first)
    .map((line) => `${line}\n`)
    .join("");
  const tail = raw
    .slice(last + 1)
    .map((line) => `\n${line}`)
    .join("");
  const span = lines.slice(first, last + 1);

  const separators = span
    .slice(1)
    .map((line, index) => `${span[index]?.suffix ?? ""}\n${line.prefix}`);

  return {
    body: span
      .map((line) => line.body)
      .filter((body) => !ASCII_BLANK.test(body))
      .join(" "),
    affix: {
      prefix: `${head}${span[0]?.prefix ?? ""}`,
      suffix: `${span[span.length - 1]?.suffix ?? ""}${tail}`,
      separators,
      lineLengths: span.map((line) => (ASCII_BLANK.test(line.body) ? 0 : line.body.length)),
    },
  };
}

export function commentText(affix: CommentAffix, translation: string): string {
  const lines = reflowLines(translation, affix.lineLengths);
  const body = lines
    .map((line, index) => (index === 0 ? line : `${affix.separators[index - 1] ?? ""}${line}`))
    .join("");

  return `${affix.prefix}${body}${affix.suffix}`;
}

function isOutermostCodeComment(comment: Element): boolean {
  if (comment.matches(CODE_CONTAINER_SELECTOR) || flatClosest(comment, HARD_EXCLUDED_SELECTOR))
    return false;

  const container = comment.parentElement?.closest(CODE_CONTAINER_SELECTOR);

  if (!container) return false;

  const outer = comment.parentElement?.closest(COMMENT_SELECTOR);

  return !outer || outer === container || !container.contains(outer);
}

export function* codeCommentsIn(within: Element): Generator<Element> {
  const enclosing = within.closest(COMMENT_SELECTOR);
  const candidates = [
    ...(enclosing ? [enclosing] : []),
    ...within.querySelectorAll(COMMENT_SELECTOR),
  ];

  for (const comment of candidates) if (isOutermostCodeComment(comment)) yield comment;
}
