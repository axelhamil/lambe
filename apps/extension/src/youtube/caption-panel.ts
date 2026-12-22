import { Option } from "@lambe/kernel/option";
import { YOUTUBE_SELECTORS } from "@lambe/translation/infrastructure/youtube/youtube-selectors";
import type { UiText } from "../i18n/ui-text";
import { createPanel } from "../panels/panel";
import { type CaptionStyle, DEFAULT_CAPTION_STYLE } from "../settings/caption-style";
import panelCss from "./caption-panel.css?raw";
import type { Direction } from "./caption-place";
import type { CaptionStartEvents, CaptionStartView } from "./caption-start-row";
import { cycleTabStops } from "./caption-tab-stops";
import { CAPTION_PANEL_TAG, controlsLift, FAILURE_NOTICE_TAG } from "./controls-lift";
import { keepFromPlayer } from "./keep-from-player";
import { isOnTheVideo, playerStage, setOn } from "./player-stage";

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

const OPEN_CLASS = "lambe-panel-open";
const OUTSIDE_EVENTS = ["click", "contextmenu"];
const LEAVING_EVENTS = ["fullscreenchange", YOUTUBE_SELECTORS.navigateFinishEvent];

export function mountCaptionPanel(
  doc: Document,
  events: CaptionPanelEvents,
  text: UiText,
): CaptionPanel {
  const host = doc.createElement(CAPTION_PANEL_TAG);
  const panel = createPanel(host, panelCss);
  let style = DEFAULT_CAPTION_STYLE;
  let start: CaptionStartView = { always: false, channel: Option.none() };
  let transcript = { offered: false, open: false };
  let opener: HTMLElement | undefined;
  let listeners: AbortController | undefined;

  host.setAttribute("role", "dialog");
  host.setAttribute("aria-label", text.translate("youtube.style"));

  const close = (returnFocus: boolean): void => {
    if (listeners === undefined) return;

    listeners.abort();
    listeners = undefined;
    panel.hide();
    host.remove();
    events.onToggle(false);

    if (returnFocus) opener?.focus();

    opener = undefined;
  };

  const showTranscript = (): void => {
    const from = opener;

    close(false);

    if (from !== undefined) events.onTranscript(from);
  };

  const draw = (): void => {
    if (listeners === undefined) return;

    const { onChange, onNudge, onHome, onStartAlways, onStartChannel } = events;

    panel.show(
      {
        panel: "captions",
        props: {
          style,
          start,
          transcript,
          text,
          onChange,
          onNudge,
          onHome,
          onStartAlways,
          onStartChannel,
          onTranscript: showTranscript,
        },
      },
      true,
    );
  };

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" && event.key !== "Tab") return;

    event.preventDefault();

    if (event.key === "Escape") close(true);
    else if (host.shadowRoot !== null) cycleTabStops(host.shadowRoot, event.shiftKey);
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
    draw();
  };

  host.addEventListener("keydown", onKeydown);
  host.addEventListener("contextmenu", (event) => event.preventDefault());
  keepFromPlayer(host);

  return {
    toggle(from) {
      if (listeners === undefined) open(from);
      else close(true);
    },
    render(next) {
      style = next;
      draw();
    },
    renderStart(next) {
      start = next;
      draw();
    },
    showTranscriptOpen(open) {
      transcript = { ...transcript, open };
      draw();
    },
    offerTranscript(offered) {
      transcript = { ...transcript, offered };
      draw();
    },
    destroy() {
      close(false);
    },
  };
}
