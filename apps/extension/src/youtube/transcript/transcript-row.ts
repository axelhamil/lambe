import type {
  Transcript,
  TranscriptLine,
  TranscriptStatus,
} from "@lambe/translation/domain/caption/transcript";
import {
  matchesIn,
  type SearchableText,
  searchable,
} from "@lambe/translation/domain/caption/transcript-search";
import type { MessageKey } from "../../i18n/t";
import type { UiText } from "../../i18n/ui-text";
import { clockOf } from "./clock";

export interface TranscriptRow {
  item: HTMLLIElement;
  button: HTMLButtonElement;
  startMs: number;
  render(line: TranscriptLine, query: string): void;
  search(query: string): void;
}

export type RowLanguages = Pick<Transcript, "source" | "target">;

const STATUS_NOTE: Partial<Record<TranscriptStatus, MessageKey>> = {
  pending: "youtube.transcript.pending",
  missed: "youtube.transcript.missed",
};

function highlighted(doc: Document, folded: SearchableText, text: string, query: string): Node[] {
  const nodes: Node[] = [];
  let from = 0;

  for (const { start, end } of matchesIn(folded, query)) {
    const mark = doc.createElement("mark");

    mark.textContent = text.slice(start, end);
    nodes.push(doc.createTextNode(text.slice(from, start)), mark);
    from = end;
  }

  return from === 0 ? [] : [...nodes, doc.createTextNode(text.slice(from))];
}

export function createTranscriptRow(
  doc: Document,
  { startMs }: TranscriptLine,
  languages: RowLanguages,
  text: UiText,
): TranscriptRow {
  const item = doc.createElement("li");
  const button = doc.createElement("button");
  const time = doc.createElement("time");
  const words = doc.createElement("span");
  let shown = "";
  let status: TranscriptStatus | undefined;
  let folded: SearchableText | undefined;
  let marked = false;

  button.type = "button";
  button.tabIndex = -1;
  time.textContent = clockOf(startMs);
  words.className = "words";
  words.dir = "auto";
  button.append(time, words);
  item.append(button);

  const describe = (next: TranscriptStatus): void => {
    const key = STATUS_NOTE[next];

    status = next;
    item.dataset.status = next;
    words.lang = (next === "translated" ? languages.target : languages.source).value;

    if (key === undefined) {
      button.removeAttribute("aria-description");
      button.removeAttribute("title");

      return;
    }

    button.setAttribute("aria-description", text.translate(key));
    button.setAttribute("title", text.translate(key));
  };

  const search = (query: string): void => {
    if (query === "") {
      if (marked) words.textContent = shown;

      marked = false;
      item.hidden = false;

      return;
    }

    folded ??= searchable(shown);

    const nodes = highlighted(doc, folded, shown, query);

    item.hidden = nodes.length === 0;

    if (nodes.length > 0) words.replaceChildren(...nodes);

    marked ||= nodes.length > 0;
  };

  return {
    item,
    button,
    startMs,
    render(line, query) {
      if (line.status !== status) describe(line.status);

      if (line.text === shown) return;

      shown = line.text;
      folded = undefined;
      marked = false;
      words.textContent = shown;
      search(query);
    },
    search,
  };
}
