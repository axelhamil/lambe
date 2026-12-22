import { YOUTUBE_SELECTORS } from "@lambe/translation/infrastructure/youtube/youtube-selectors";
import { svgElement } from "../brand/svg-element";
import { CAPTION_BACKGROUND_LABEL, CAPTION_SIZE_LABEL } from "../i18n/caption-style-labels";
import type { MessageKey } from "../i18n/t";
import type { UiText } from "../i18n/ui-text";
import {
  CAPTION_BACKGROUNDS,
  CAPTION_SIZES,
  type CaptionStyle,
  DEFAULT_CAPTION_STYLE,
} from "../settings/caption-style";
import panelCss from "./caption-panel.css?raw";
import type { Direction } from "./caption-place";
import {
  type CaptionStartEvents,
  type CaptionStartView,
  createStartRow,
} from "./caption-start-row";
import { CAPTION_PANEL_TAG, controlsLift, FAILURE_NOTICE_TAG } from "./controls-lift";
import { keepFromPlayer } from "./keep-from-player";
import { isOnTheVideo, playerStage, setOn } from "./player-stage";
import { createSentenceHint } from "./sentence-keys";

export interface CaptionPanelEvents extends CaptionStartEvents {
  onChange(change: Partial<CaptionStyle>): void;
  onToggle(open: boolean): void;
  onNudge(direction: Direction): void;
  onHome(): void;
  onTranscript(opener: HTMLElement): void;
}

export interface CaptionPanel {
  toggle(opener: HTMLElement): void;
  render(style: CaptionStyle): void;
  renderStart(view: CaptionStartView): void;
  showTranscriptOpen(open: boolean): void;
  offerTranscript(offered: boolean): void;
  destroy(): void;
}

interface Step<T extends string> {
  value: T;
  name: string;
  face: string;
}

interface Setting<T extends string> {
  row: HTMLElement;
  select(value: T): void;
}

interface Mover {
  row: HTMLElement;
  showReset(moved: boolean): void;
}

const SIZE_FACE = "A";
const ARROW_PATH = "M12 19V5M6 11l6-6 6 6";
const ARROWS: { direction: Direction; key: string; label: MessageKey }[] = [
  { direction: "left", key: "ArrowLeft", label: "youtube.position.left" },
  { direction: "up", key: "ArrowUp", label: "youtube.position.up" },
  { direction: "down", key: "ArrowDown", label: "youtube.position.down" },
  { direction: "right", key: "ArrowRight", label: "youtube.position.right" },
];
const TAB_STOPS =
  "input[type=radio]:checked, .step:not([hidden]) > input[type=checkbox], button:not([hidden])";
const OPEN_CLASS = "lambe-panel-open";
const OUTSIDE_EVENTS = ["click", "contextmenu"];
const LEAVING_EVENTS = ["fullscreenchange", YOUTUBE_SELECTORS.navigateFinishEvent];

function createSetting<T extends string>(
  doc: Document,
  label: string,
  steps: Step<T>[],
  onChoose: (value: T) => void,
): Setting<T> {
  const row = doc.createElement("div");
  const name = doc.createElement("span");
  const group = doc.createElement("div");
  const inputs = new Map<T, HTMLInputElement>();

  row.className = "setting";
  name.textContent = label;
  group.className = "steps";
  group.setAttribute("role", "radiogroup");
  group.setAttribute("aria-label", label);

  for (const step of steps) {
    const box = doc.createElement("label");
    const input = doc.createElement("input");

    box.className = "step";
    box.dataset.step = step.value;
    input.type = "radio";
    input.name = label;
    input.setAttribute("aria-label", step.name);
    input.addEventListener("change", () => onChoose(step.value));
    inputs.set(step.value, input);
    box.append(input, step.face);
    group.append(box);
  }

  row.append(name, group);

  return {
    row,
    select(value) {
      const input = inputs.get(value);

      if (input !== undefined) input.checked = true;
    },
  };
}

function createArrow(doc: Document): SVGElement {
  const icon = svgElement(doc, "svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });

  icon.append(svgElement(doc, "path", { d: ARROW_PATH }));

  return icon;
}

function createMover(
  doc: Document,
  text: UiText,
  events: Pick<CaptionPanelEvents, "onNudge" | "onHome">,
): Mover {
  const row = doc.createElement("div");
  const name = doc.createElement("span");
  const reset = doc.createElement("button");
  const group = doc.createElement("div");
  const label = text.translate("youtube.position.label");
  const arrows = ARROWS.map(({ direction, key, label: arrowLabel }) => {
    const button = doc.createElement("button");

    button.type = "button";
    button.className = "step";
    button.dataset.direction = direction;
    button.setAttribute("aria-label", text.translate(arrowLabel));
    button.append(createArrow(doc));
    button.addEventListener("click", () => events.onNudge(direction));

    return { direction, key, button };
  });

  row.className = "setting";
  name.textContent = label;
  reset.type = "button";
  reset.className = "step reset";
  reset.textContent = text.translate("youtube.position.reset");
  reset.hidden = true;
  reset.addEventListener("click", () => {
    arrows[0]?.button.focus();
    events.onHome();
  });
  group.className = "steps";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", label);
  group.addEventListener("keydown", (event) => {
    const arrow = arrows.find(({ key }) => key === event.key);

    if (arrow === undefined) return;

    event.preventDefault();
    arrow.button.focus();
    events.onNudge(arrow.direction);
  });
  group.append(...arrows.map(({ button }) => button));
  row.append(name, reset, group);

  return {
    row,
    showReset(moved) {
      reset.hidden = !moved;
    },
  };
}

function createTranscriptRow(doc: Document, text: UiText, onPress: () => void) {
  const row = doc.createElement("div");
  const name = doc.createElement("span");
  const button = doc.createElement("button");

  row.className = "setting";
  name.textContent = text.translate("youtube.transcript.title");
  button.type = "button";
  button.className = "step";
  button.addEventListener("click", onPress);
  row.append(name, button);

  return {
    row,
    offer(offered: boolean): void {
      row.hidden = !offered;
      button.hidden = !offered;
    },
    showOpen(open: boolean): void {
      const label = open ? "youtube.transcript.hideLabel" : "youtube.transcript.showLabel";

      button.textContent = text.translate(
        open ? "youtube.transcript.hide" : "youtube.transcript.show",
      );
      button.setAttribute("aria-label", text.translate(label));
      button.setAttribute("aria-expanded", String(open));
    },
  };
}

export function mountCaptionPanel(
  doc: Document,
  events: CaptionPanelEvents,
  text: UiText,
): CaptionPanel {
  const host = doc.createElement(CAPTION_PANEL_TAG);
  const root = host.attachShadow({ mode: "open" });
  const style = doc.createElement("style");
  const settings = doc.createElement("div");
  const named = <T extends string>(
    values: readonly T[],
    labels: Record<T, MessageKey>,
    face?: string,
  ): Step<T>[] =>
    values.map((value) => {
      const name = text.translate(labels[value]);

      return { value, name, face: face ?? name };
    });
  const size = createSetting(
    doc,
    text.translate("youtube.size.label"),
    named(CAPTION_SIZES, CAPTION_SIZE_LABEL, SIZE_FACE),
    (value) => events.onChange({ size: value }),
  );
  const background = createSetting(
    doc,
    text.translate("youtube.background.label"),
    named(CAPTION_BACKGROUNDS, CAPTION_BACKGROUND_LABEL),
    (value) => events.onChange({ background: value }),
  );
  const mover = createMover(doc, text, events);
  const start = createStartRow(doc, text, events);
  const transcript = createTranscriptRow(doc, text, () => {
    const from = opener;

    close(false);

    if (from !== undefined) events.onTranscript(from);
  });
  let opener: HTMLElement | undefined;
  let listeners: AbortController | undefined;

  style.textContent = panelCss;
  settings.className = "settings";
  settings.append(
    transcript.row,
    size.row,
    background.row,
    mover.row,
    start.row,
    createSentenceHint(doc, text),
  );
  root.append(style, settings);
  host.setAttribute("role", "dialog");
  host.setAttribute("aria-label", text.translate("youtube.style"));

  const tabStops = (): HTMLElement[] => [...settings.querySelectorAll<HTMLElement>(TAB_STOPS)];

  const close = (returnFocus: boolean): void => {
    if (listeners === undefined) return;

    listeners.abort();
    listeners = undefined;
    host.remove();
    events.onToggle(false);

    if (returnFocus) opener?.focus();

    opener = undefined;
  };

  const cycle = (backwards: boolean): void => {
    const stops = tabStops();
    const current = stops.findIndex((stop) => stop.matches(":focus"));
    const next = (current + (backwards ? -1 : 1) + stops.length) % stops.length;

    stops[next]?.focus();
  };

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" && event.key !== "Tab") return;

    event.preventDefault();

    if (event.key === "Tab") cycle(event.shiftKey);
    else close(true);
  };

  const onOutside = (event: Event): void => {
    if (!event.isTrusted) return;

    const path = event.composedPath();

    if (path.includes(host) || (opener !== undefined && path.includes(opener))) return;

    close(false);

    if (event.type !== "click" || !(event.target instanceof Element)) return;

    const stage = playerStage(doc);
    const onNotice = event.target.closest(FAILURE_NOTICE_TAG) !== null;

    if (stage !== undefined && !onNotice && isOnTheVideo(stage, event.target))
      event.stopImmediatePropagation();
  };

  const open = (from: HTMLElement): void => {
    const stage = playerStage(doc);

    if (stage === undefined) return;

    const opened = new AbortController();
    const { player, element } = stage;
    const outside = { capture: true, signal: opened.signal };
    const place = (): void =>
      host.style.setProperty("--lambe-controls-lift", `${controlsLift(stage)}px`);
    const resizes = new ResizeObserver(place);
    const leave = (): void => close(false);

    opener = from;
    listeners = opened;
    place();
    element.classList.add(OPEN_CLASS);
    setOn(stage, host);
    resizes.observe(player);
    opened.signal.addEventListener("abort", () => {
      resizes.disconnect();
      element.classList.remove(OPEN_CLASS);
    });

    for (const type of OUTSIDE_EVENTS) window.addEventListener(type, onOutside, outside);

    for (const type of LEAVING_EVENTS) doc.addEventListener(type, leave, { signal: opened.signal });

    events.onToggle(true);
    tabStops()[0]?.focus();
  };

  host.addEventListener("keydown", onKeydown);
  host.addEventListener("contextmenu", (event) => event.preventDefault());
  keepFromPlayer(host);

  const render = (next: CaptionStyle): void => {
    size.select(next.size);
    background.select(next.background);
    mover.showReset(next.place !== undefined);
  };

  render(DEFAULT_CAPTION_STYLE);
  transcript.showOpen(false);

  return {
    toggle(from) {
      if (listeners === undefined) open(from);
      else close(true);
    },
    render,
    renderStart: start.render,
    showTranscriptOpen: transcript.showOpen,
    offerTranscript: transcript.offer,
    destroy() {
      close(false);
    },
  };
}
