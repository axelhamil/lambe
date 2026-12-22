import type { CaptionFileFormat } from "@lambe/translation/domain/caption/caption-file";
import type { UiText } from "../../i18n/ui-text";

export interface ExportView {
  missing: number;
  finishing: boolean;
}

export interface TranscriptExportEvents {
  download(format: CaptionFileFormat): void;
  translateAll(): void;
  onAsk(asking: boolean): void;
}

export interface TranscriptExport {
  element: HTMLElement;
  render(view: ExportView | undefined): void;
  isAsking(): boolean;
  cancel(): void;
}

const isComplete = ({ missing, finishing }: ExportView): boolean => missing === 0 && !finishing;

const FORMATS: CaptionFileFormat[] = ["srt", "vtt"];

export function createTranscriptExport(
  doc: Document,
  events: TranscriptExportEvents,
  text: UiText,
): TranscriptExport {
  const element = doc.createElement("div");
  const choice = doc.createElement("div");
  const name = doc.createElement("span");
  const question = doc.createElement("div");
  const sentence = doc.createElement("p");
  let shown: ExportView | undefined;
  let asked: { format: CaptionFileFormat; from: HTMLElement } | undefined;

  const createButton = (label: string, className: string, onPress: () => void) => {
    const button = doc.createElement("button");

    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", onPress);

    return button;
  };

  const paint = (): void => {
    const { missing, finishing } = shown ?? { missing: 0, finishing: false };

    element.hidden = shown === undefined;
    choice.hidden = asked !== undefined;
    question.hidden = asked === undefined;
    sentence.textContent =
      missing === 0
        ? text.translate("youtube.transcript.changing")
        : text.translate("youtube.transcript.missing", text.number(missing));
    finish.textContent = text.translate(
      finishing ? "youtube.transcript.wait" : "youtube.transcript.finishFirst",
    );
  };

  const close = (): void => {
    const from = asked?.from;

    asked = undefined;
    paint();
    events.onAsk(false);
    from?.focus({ preventScroll: true });
  };

  const finish = createButton("", "action", () => {
    if (shown?.finishing === false) events.translateAll();

    close();
  });
  const anyway = createButton(text.translate("youtube.transcript.anyway"), "action quiet", () => {
    if (asked !== undefined) events.download(asked.format);

    close();
  });

  const ask = (format: CaptionFileFormat, from: HTMLElement): void => {
    if (shown === undefined) return;

    if (isComplete(shown)) {
      events.download(format);

      return;
    }

    asked = { format, from };
    paint();
    events.onAsk(true);
    finish.focus({ preventScroll: true });
  };

  element.className = "export";
  choice.className = "choice";
  question.className = "question";
  question.setAttribute("role", "group");
  question.setAttribute("aria-labelledby", "missing");
  sentence.id = "missing";
  name.textContent = text.translate("youtube.transcript.download");
  choice.append(name);

  for (const format of FORMATS) {
    const face = format.toUpperCase();
    const button = createButton(face, "action quiet", () => ask(format, button));

    button.setAttribute("aria-label", text.translate("youtube.transcript.downloadAs", face));
    choice.append(button);
  }

  question.append(sentence, finish, anyway);
  element.append(choice, question);
  paint();

  return {
    element,
    render(view) {
      shown = view;

      if (asked !== undefined && (view === undefined || isComplete(view))) close();
      else paint();
    },
    isAsking: () => asked !== undefined,
    cancel: close,
  };
}
