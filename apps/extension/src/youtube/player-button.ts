import { isShowingTranslation, type ViewState } from "@lambe/translation/application/view-state";
import { YOUTUBE_SELECTORS } from "@lambe/translation/infrastructure/youtube/youtube-selectors";
import { GLYPH_PATH } from "../brand/glyph-path";
import type { UiText } from "../i18n/ui-text";
import { mountPlayerTooltip } from "./player-tooltip";

export interface PlayerButton {
  render(state: ViewState): void;
  showStyleOpen(open: boolean): void;
  destroy(): void;
}

export interface PlayerButtonEvents {
  onToggle(): void;
  onStyle(opener: HTMLElement): void;
}

const SVG_NS = "http://www.w3.org/2000/svg";
const BUTTON_CLASS = "lambe-ytp-button";
const PULSE_CLASS = "lambe-ytp-button-pulse";
const STYLE_CLASS = "lambe-ytp-style";
const MASK_ID = "lambe-ytp-glyph-cutout";
const FRAME_PATH = "M3 3h18a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z";
const FRAME_OUTLINE_PATH = `${FRAME_PATH}M3 5v14h18V5z`;
const ARROW_PATH = "M4 14.5l4-4 4 4";
const GLYPH_TRANSFORM = "translate(12 12) scale(0.5) translate(-16.71 -30.57)";
const GLYPH_STROKE_WIDTH = "1.5";

function svgElement(doc: Document, name: string, attributes: Record<string, string>): SVGElement {
  const element = doc.createElementNS(SVG_NS, name);

  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);

  return element;
}

function glyphPath(doc: Document, ink: string, className?: string): SVGElement {
  const path = svgElement(doc, "path", {
    d: GLYPH_PATH,
    transform: GLYPH_TRANSFORM,
    fill: ink,
    stroke: ink,
    "stroke-width": GLYPH_STROKE_WIDTH,
    "stroke-linejoin": "round",
  });

  if (className) path.setAttribute("class", className);

  return path;
}

function createIcon(doc: Document): SVGElement {
  const icon = svgElement(doc, "svg", {
    width: "24",
    height: "24",
    viewBox: "0 0 24 24",
    "aria-hidden": "true",
  });
  const defs = svgElement(doc, "defs", {});
  const mask = svgElement(doc, "mask", { id: MASK_ID });

  mask.append(
    svgElement(doc, "rect", { width: "24", height: "24", fill: "white" }),
    glyphPath(doc, "black"),
  );
  defs.append(mask);
  icon.append(
    defs,
    svgElement(doc, "path", {
      class: "lambe-ytp-off",
      d: FRAME_OUTLINE_PATH,
      "fill-rule": "evenodd",
      fill: "white",
    }),
    glyphPath(doc, "white", "lambe-ytp-off lambe-ytp-glyph"),
    svgElement(doc, "path", {
      class: "lambe-ytp-on",
      d: FRAME_PATH,
      mask: `url(#${MASK_ID})`,
      fill: "white",
    }),
  );

  return icon;
}

function createArrow(doc: Document): SVGElement {
  const icon = svgElement(doc, "svg", {
    width: "16",
    height: "24",
    viewBox: "0 0 16 24",
    "aria-hidden": "true",
  });

  icon.append(
    svgElement(doc, "path", {
      d: ARROW_PATH,
      fill: "none",
      stroke: "white",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
  );

  return icon;
}

function createButton(
  doc: Document,
  className: string,
  label: string,
  icon: SVGElement,
): HTMLButtonElement {
  const button = doc.createElement("button");

  button.type = "button";
  button.className = `ytp-button ${className}`;
  button.setAttribute("aria-label", label);
  button.setAttribute("data-title-no-tooltip", label);
  button.append(icon);

  return button;
}

function labelOf(state: ViewState, text: UiText): string {
  return text.translate(isShowingTranslation(state) ? "youtube.buttonOn" : "youtube.button");
}

function hintOf(state: ViewState, text: UiText): string {
  if (state.kind === "translating") return text.translate("youtube.translating");

  if (state.kind === "error") return text.renderError(state.error);

  return labelOf(state, text);
}

export function mountPlayerButton(
  doc: Document,
  events: PlayerButtonEvents,
  text: UiText,
): PlayerButton {
  const styleLabel = text.translate("youtube.style");
  const button = createButton(doc, BUTTON_CLASS, text.translate("youtube.button"), createIcon(doc));
  const styleButton = createButton(doc, STYLE_CLASS, styleLabel, createArrow(doc));
  const tooltip = mountPlayerTooltip(doc);
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let hint = text.translate("youtube.button");
  let failed = false;
  let styleOpen = false;
  let hovered: Element | undefined;

  button.setAttribute("aria-pressed", "false");
  styleButton.setAttribute("aria-haspopup", "dialog");
  styleButton.setAttribute("aria-expanded", "false");

  const place = (): void => {
    const subtitles = doc.querySelector(YOUTUBE_SELECTORS.subtitlesButton);

    if (subtitles === null) return;

    if (
      subtitles.previousElementSibling === styleButton &&
      styleButton.previousElementSibling === button
    )
      return;

    subtitles.before(button, styleButton);
  };

  const showTooltip = (): void => {
    if (hovered === undefined || styleOpen) {
      tooltip.hide();

      return;
    }

    if (hovered === button) tooltip.show(button, hint, failed);
    else tooltip.show(styleButton, styleLabel, false);
  };

  const hover = (anchor: Element | undefined): void => {
    hovered = anchor;
    showTooltip();
  };

  const openStyle = (event: Event, opener: HTMLElement): void => {
    event.preventDefault();
    event.stopPropagation();
    events.onStyle(opener);
  };

  const observer = new MutationObserver(place);

  button.addEventListener("click", () => events.onToggle(), options);
  styleButton.addEventListener("click", (event) => openStyle(event, styleButton), options);

  for (const anchor of [button, styleButton]) {
    anchor.addEventListener("contextmenu", (event) => openStyle(event, anchor), options);
    anchor.addEventListener("mouseenter", () => hover(anchor), options);
    anchor.addEventListener("focus", () => hover(anchor), options);
    anchor.addEventListener("mouseleave", () => hover(undefined), options);
    anchor.addEventListener("blur", () => hover(undefined), options);
  }

  observer.observe(doc.querySelector(YOUTUBE_SELECTORS.player) ?? doc.documentElement, {
    childList: true,
    subtree: true,
  });
  place();

  return {
    render(state) {
      const label = labelOf(state, text);

      hint = hintOf(state, text);
      failed = state.kind === "error";
      button.setAttribute("aria-pressed", String(isShowingTranslation(state)));
      button.setAttribute("aria-label", label);
      button.setAttribute("data-title-no-tooltip", label);
      button.classList.toggle(PULSE_CLASS, state.kind === "translating");

      if (failed) {
        button.setAttribute("data-state", "error");
        button.setAttribute("aria-description", hint);
      } else {
        button.removeAttribute("data-state");
        button.removeAttribute("aria-description");
      }

      showTooltip();
    },
    showStyleOpen(open) {
      styleOpen = open;
      styleButton.setAttribute("aria-expanded", String(open));
      showTooltip();
    },
    destroy() {
      observer.disconnect();
      listeners.abort();
      button.remove();
      styleButton.remove();
      tooltip.destroy();
    },
  };
}
