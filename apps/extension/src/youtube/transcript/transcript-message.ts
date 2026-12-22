export interface MessageAction {
  label: string;
  run(): void;
}

export interface MessageView {
  message: string;
  action?: MessageAction;
  progress?: { value: number; max: number };
}

export interface TranscriptMessage {
  element: HTMLElement;
  render(view: MessageView | undefined): void;
}

export function createTranscriptMessage(doc: Document, className: string): TranscriptMessage {
  const element = doc.createElement("div");
  const bar = doc.createElement("progress");
  const sentence = doc.createElement("p");
  const button = doc.createElement("button");
  let run = (): void => undefined;

  element.className = className;
  bar.setAttribute("aria-hidden", "true");
  sentence.setAttribute("role", "status");
  button.type = "button";
  button.className = "action";
  button.addEventListener("click", () => run());
  element.append(bar, sentence, button);

  return {
    element,
    render(view) {
      element.hidden = view === undefined;

      if (view === undefined) return;

      const { message, action, progress } = view;

      sentence.setAttribute("aria-live", progress === undefined ? "polite" : "off");

      if (sentence.textContent !== message) sentence.textContent = message;

      bar.hidden = progress === undefined;
      bar.max = progress?.max ?? 1;
      bar.value = progress?.value ?? 0;
      button.hidden = action === undefined;
      button.textContent = action?.label ?? "";
      run = () => action?.run();
    },
  };
}
