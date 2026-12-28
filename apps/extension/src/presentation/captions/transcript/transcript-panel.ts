import type { CaptionViewState as ViewState } from "@lambe/captions/application/caption-view-state";
import { spokenLineAt, type Transcript } from "@lambe/captions/domain/export/transcript";
import { YOUTUBE_SELECTORS } from "@lambe/captions/infrastructure/youtube/surface/youtube-selectors";
import type { Option } from "@lambe/kernel/option";
import type { UiText } from "../../shell/i18n/ui-text";
import { createPanel } from "../../shell/panels/panel";
import { TRANSCRIPT_TAG } from "../player/controls-lift";
import { keepFromPlayer } from "../player/keep-from-player";
import { playerStage } from "../player/player-stage";
import panelCss from "./transcript.css?raw";
import { createTranscriptDock } from "./transcript-dock";
import { LIST_KEYS } from "./transcript-keys";
import type { TranscriptEvents } from "./transcript-view";

export interface TranscriptPanelEvents extends TranscriptEvents {
  onToggle(open: boolean): void;
}

export interface TranscriptPanel {
  toggle(opener: HTMLElement): void;
  isOpen(): boolean;
  hasRoom(): boolean;
  render(state: ViewState, transcript: Option<Transcript>): void;
  destroy(): void;
}

const TIME_EVENTS = ["timeupdate", "seeked"];
const MOVING_EVENTS = ["fullscreenchange", YOUTUBE_SELECTORS.navigateFinishEvent];

const DARK_THEME = "dark";

function isTyping(event: Event): boolean {
  return event.composedPath().some((node) => node instanceof HTMLInputElement);
}

function isForThePanel(event: Event): boolean {
  if (!(event instanceof KeyboardEvent) || isTyping(event)) return true;

  return LIST_KEYS.includes(event.key) || event.key === "Escape";
}

export function mountTranscriptPanel(
  doc: Document,
  events: TranscriptPanelEvents,
  text: UiText,
): TranscriptPanel {
  const host = doc.createElement(TRANSCRIPT_TAG);
  const panel = createPanel(host, panelCss);
  let opener: HTMLElement | undefined;
  let opened: AbortController | undefined;
  let state: ViewState | undefined;
  let shown: Transcript | undefined;
  let current = -1;
  let moves = 0;
  let search = "";
  const dock = createTranscriptDock(host, () => {
    moves += 1;
  });

  host.setAttribute("role", "region");
  host.setAttribute("aria-label", text.translate("youtube.transcript.title"));
  keepFromPlayer(host, isForThePanel);

  const timeMs = (): number => {
    const video = playerStage(doc)?.player.querySelector(YOUTUBE_SELECTORS.video);

    return video instanceof HTMLMediaElement ? Math.round(video.currentTime * 1000) : 0;
  };

  const showsAd = (): boolean =>
    playerStage(doc)?.player.classList.contains(YOUTUBE_SELECTORS.adShowingClass) === true;

  const isDark = (): boolean =>
    host.dataset.dock === "over" || doc.documentElement.hasAttribute(DARK_THEME);

  const draw = (): void => {
    if (opened === undefined) return;

    panel.show(
      {
        panel: "transcript",
        props: {
          state,
          transcript: shown,
          current,
          moves,
          search,
          events,
          text,
          onSearch: searchFor,
          onClose: () => shut(true),
        },
      },
      isDark(),
    );
  };

  const searchFor = (next: string): void => {
    search = next;
    draw();
  };

  const shut = (returnFocus: boolean): void => {
    if (opened === undefined) return;

    opened.abort();
    opened = undefined;
    panel.hide();
    dock.release();
    events.onToggle(false);

    if (returnFocus) opener?.focus();

    opener = undefined;
  };

  const redock = (): void => {
    if (opened === undefined) return;

    if (dock.attach()) draw();
    else shut(false);
  };

  const followTo = (time: number): void => {
    const next = spokenLineAt(shown?.lines ?? [], time);

    if (next === current) return;

    current = next;
    draw();
  };

  const follow = (): void => {
    if (shown !== undefined && !showsAd()) followTo(timeMs());
  };

  const open = (from: HTMLElement): void => {
    if (!dock.attach()) return;

    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    const resizes = new ResizeObserver(redock);
    const theme = new MutationObserver(draw);
    const player = playerStage(doc)?.player;

    opener = from;
    opened = listeners;

    if (player !== undefined) resizes.observe(player);

    listeners.signal.addEventListener("abort", () => resizes.disconnect());
    window.addEventListener("resize", redock, options);
    window.addEventListener("pointerup", () => window.requestAnimationFrame(redock), {
      ...options,
      capture: true,
    });

    for (const type of MOVING_EVENTS) doc.addEventListener(type, redock, options);
    for (const type of TIME_EVENTS)
      doc.addEventListener(type, follow, { capture: true, signal: listeners.signal });

    listeners.signal.addEventListener("abort", () => theme.disconnect());
    theme.observe(doc.documentElement, { attributeFilter: [DARK_THEME] });
    draw();
    events.onToggle(true);
  };

  return {
    toggle(from) {
      if (opened === undefined) open(from);
      else shut(true);
    },
    isOpen: () => opened !== undefined,
    hasRoom: () => dock.hasRoom(),
    render(nextState, transcript) {
      const focused = host.shadowRoot?.activeElement;
      const next = transcript.toUndefined();

      if (shown?.videoId.value !== next?.videoId.value) search = "";

      state = nextState;
      shown = next;
      current = spokenLineAt(next?.lines ?? [], timeMs());
      draw();

      if (focused?.isConnected === false)
        host.shadowRoot?.querySelector("input")?.focus({ preventScroll: true });
    },
    destroy: () => shut(false),
  };
}
