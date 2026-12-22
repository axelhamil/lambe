import type { Option } from "@lambe/kernel/option";
import type { MessageKey } from "../i18n/t";
import type { UiText } from "../i18n/ui-text";

export interface CaptionStartEvents {
  onStartAlways(on: boolean): void;
  onStartChannel(on: boolean): void;
}

export interface CaptionStartView {
  always: boolean;
  channel: Option<boolean>;
}

export interface StartRow {
  row: HTMLElement;
  render(view: CaptionStartView): void;
}

export function createStartRow(doc: Document, text: UiText, events: CaptionStartEvents): StartRow {
  const row = doc.createElement("div");
  const name = doc.createElement("span");
  const group = doc.createElement("div");
  const label = text.translate("youtube.start.label");
  const createSwitch = (key: MessageKey, onChange: (on: boolean) => void) => {
    const box = doc.createElement("label");
    const input = doc.createElement("input");
    const face = text.translate(key);

    box.className = "step";
    input.type = "checkbox";
    input.setAttribute("aria-label", face);
    input.addEventListener("change", () => onChange(input.checked));
    box.append(input, face);
    group.append(box);

    return { box, input };
  };
  const channel = createSwitch("youtube.start.channel", (on) => events.onStartChannel(on));
  const always = createSwitch("youtube.start.always", (on) => events.onStartAlways(on));

  row.className = "setting";
  name.textContent = label;
  group.className = "steps";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", label);
  row.append(name, group);

  return {
    row,
    render(view) {
      always.input.checked = view.always;
      channel.input.checked = view.channel.unwrapOr(false);
      channel.box.hidden = view.channel.isNone();
    },
  };
}
