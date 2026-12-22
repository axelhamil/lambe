import type { Option } from "@lambe/kernel/option";
import type { ViewState } from "@lambe/translation/application/view-state";
import type { CaptionFileFormat } from "@lambe/translation/domain/caption/caption-file";
import { type Transcript, transcriptProgress } from "@lambe/translation/domain/caption/transcript";
import { YOUTUBE_SELECTORS } from "@lambe/translation/infrastructure/youtube/youtube-selectors";
import { crossIcon } from "../../brand/cross-icon";
import type { UiText } from "../../i18n/ui-text";
import { TRANSCRIPT_TAG } from "../controls-lift";
import { keepFromPlayer } from "../keep-from-player";
import { playerStage } from "../player-stage";
import panelCss from "./transcript.css?raw";
import { createTranscriptDock } from "./transcript-dock";
import { createTranscriptExport } from "./transcript-export";
import { createTranscriptList, LIST_KEYS } from "./transcript-list";
import { createTranscriptMessage } from "./transcript-message";
import { emptyView, footerView, type TranscriptActions } from "./transcript-state";

export interface TranscriptPanelEvents extends TranscriptActions {
  onSeek(ms: number): void;
  onToggle(open: boolean): void;
  download(format: CaptionFileFormat): void;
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
  const root = host.attachShadow({ mode: "open" });
  const style = doc.createElement("style");
  const header = doc.createElement("header");
  const title = doc.createElement("h2");
  const close = doc.createElement("button");
  const field = doc.createElement("input");
  const found = doc.createElement("p");
  const list = createTranscriptList(doc, (ms) => events.onSeek(ms), text);
  const empty = createTranscriptMessage(doc, "empty");
  const unmatched = createTranscriptMessage(doc, "empty");
  const footer = createTranscriptMessage(doc, "footer");
  const files = createTranscriptExport(
    doc,
    {
      download: (format) => events.download(format),
      translateAll: () => events.translateAll(),
      onAsk: (asking) => {
        footer.element.hidden = asking || shown === undefined;
      },
    },
    text,
  );
  const dock = createTranscriptDock(host, () => list.settle());
  let opener: HTMLElement | undefined;
  let opened: AbortController | undefined;
  let shown: Transcript | undefined;

  style.textContent = panelCss;
  title.textContent = text.translate("youtube.transcript.title");
  close.type = "button";
  close.className = "close";
  close.setAttribute("aria-label", text.translate("youtube.transcript.close"));
  close.append(crossIcon(doc));
  field.type = "search";
  field.placeholder = text.translate("youtube.transcript.search");
  field.setAttribute("aria-label", text.translate("youtube.transcript.search"));
  field.autocomplete = "off";
  field.spellcheck = false;
  found.className = "found";
  found.setAttribute("role", "status");
  header.append(title, close, field, found);
  root.append(
    style,
    header,
    list.element,
    unmatched.element,
    empty.element,
    footer.element,
    files.element,
  );
  host.setAttribute("role", "region");
  host.setAttribute("aria-label", text.translate("youtube.transcript.title"));
  keepFromPlayer(host, isForThePanel);

  const timeMs = (): number => {
    const video = playerStage(doc)?.player.querySelector(YOUTUBE_SELECTORS.video);

    return video instanceof HTMLMediaElement ? Math.round(video.currentTime * 1000) : 0;
  };

  const showsAd = (): boolean =>
    playerStage(doc)?.player.classList.contains(YOUTUBE_SELECTORS.adShowingClass) === true;

  const showFiles = ({ kind }: ViewState): void => {
    if (shown === undefined) {
      files.render(undefined);

      return;
    }

    const { missed, pending } = transcriptProgress(shown.lines);

    files.render({
      missing: missed + pending,
      finishing: shown.finishing && kind !== "error",
    });
  };

  const showResults = (): void => {
    const count = list.count();
    const searching = shown !== undefined && field.value.trim() !== "";
    const nothing = searching && count === 0;
    const partial = shown?.lines.some(({ status }) => status === "pending") === true;

    found.hidden = !searching || nothing;
    found.textContent = searching
      ? text.translate("youtube.transcript.found", text.number(count))
      : "";
    unmatched.render(
      nothing
        ? {
            message: text.translate(
              partial ? "youtube.transcript.notFoundYet" : "youtube.transcript.notFound",
            ),
          }
        : undefined,
    );
    list.element.hidden = shown === undefined || nothing;
  };

  const search = (): void => {
    list.search(field.value);
    showResults();
  };

  const clearSearch = (): void => {
    field.value = "";
    search();
  };

  const shut = (returnFocus: boolean): void => {
    if (opened === undefined) return;

    opened.abort();
    opened = undefined;
    dock.release();
    events.onToggle(false);

    if (returnFocus) opener?.focus();

    opener = undefined;
  };

  const redock = (): void => {
    if (opened !== undefined && !dock.attach()) shut(false);
  };

  const follow = (): void => {
    if (shown !== undefined && !showsAd()) list.follow(timeMs());
  };

  const open = (from: HTMLElement): void => {
    if (!dock.attach()) return;

    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    const resizes = new ResizeObserver(redock);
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

    events.onToggle(true);
    list.settle();
    field.focus({ preventScroll: true });
  };

  close.addEventListener("click", () => shut(true));
  field.addEventListener("input", search);
  field.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "Enter") return;

    event.preventDefault();
    list.focusFirst();
  });
  host.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;

    event.preventDefault();

    if (files.isAsking()) files.cancel();
    else if (isTyping(event) && field.value !== "") clearSearch();
    else shut(true);
  });

  return {
    toggle(from) {
      if (opened === undefined) open(from);
      else shut(true);
    },
    isOpen: () => opened !== undefined,
    hasRoom: () => dock.hasRoom(),
    render(state, transcript) {
      const focused = root.activeElement;
      const next = transcript.toUndefined();
      const changed = shown?.videoId.value !== next?.videoId.value;

      shown = next;

      if (next === undefined) list.clear();
      else list.render(next, timeMs());

      if (changed) clearSearch();
      else showResults();

      empty.render(next === undefined ? emptyView(state, events, text) : undefined);
      footer.render(next === undefined ? undefined : footerView(state, next, events, text));
      showFiles(state);
      footer.element.hidden = next === undefined || files.isAsking();

      if (focused?.closest("[hidden]") || focused?.isConnected === false)
        field.focus({ preventScroll: true });
    },
    destroy: () => shut(false),
  };
}
