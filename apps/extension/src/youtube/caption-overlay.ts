import type { CaptionDisplay } from "@lambe/translation/application/ports/caption-display";
import type { ViewState } from "@lambe/translation/application/view-state";
import { activeLines, type CaptionLine } from "@lambe/translation/domain/caption/caption-timeline";
import { YOUTUBE_SELECTORS } from "@lambe/translation/infrastructure/youtube/youtube-selectors";
import type { UiText } from "../i18n/ui-text";
import {
  type CaptionPlace,
  type CaptionStyle,
  DEFAULT_CAPTION_STYLE,
} from "../settings/caption-style";
import { mountCaptionMover } from "./caption-mover";
import overlayCss from "./caption-overlay.css?raw";
import type { Direction } from "./caption-place";
import { CAPTION_PANEL_TAG, captionsLift } from "./controls-lift";

export interface CaptionOverlay extends CaptionDisplay {
  restyle(style: CaptionStyle): void;
  follow(state: ViewState): void;
  nudge(direction: Direction): void;
  goHome(): void;
  destroy(): void;
}

interface Binding {
  player: Element;
  release(): void;
}

const HOST_TAG = "lambe-captions";
const PLAY_EVENTS = ["play", "playing"];
const STILL_EVENTS = ["pause", "seeked"];
const LIFT_PROPERTY = "--lambe-controls-lift";
const FIT_PROPERTY = "--lambe-caption-fit";
const WIDEST_SHARE = 0.98;

export function mountCaptionOverlay(
  doc: Document,
  text: UiText,
  onMove?: (place: CaptionPlace | undefined) => void,
): CaptionOverlay {
  const host = doc.createElement(HOST_TAG);
  const root = host.attachShadow({ mode: "open" });
  const style = doc.createElement("style");
  const box = doc.createElement("div");
  let lines: CaptionLine[] = [];
  let shown = "";
  let translating = false;

  const textElement = (className: string, content: string): HTMLDivElement => {
    const element = doc.createElement("div");

    element.className = className;
    element.textContent = content;

    return element;
  };
  let frame: number | undefined;
  let binding: Binding | undefined;

  style.textContent = overlayCss;
  box.className = "captions";
  root.append(style, box);

  const video = (): HTMLVideoElement | undefined => {
    const found = binding?.player.querySelector(YOUTUBE_SELECTORS.video);

    return found instanceof HTMLVideoElement ? found : undefined;
  };

  const playing = (): boolean => {
    const current = video();

    return current !== undefined && !current.paused && !current.ended;
  };

  const fit = (): void => {
    host.style.removeProperty(FIT_PROPERTY);

    const room = host.clientWidth * WIDEST_SHARE;
    const width = box.offsetWidth;

    if (width > room) host.style.setProperty(FIT_PROPERTY, `${room / width}`);
  };

  const mover = mountCaptionMover(host, box, {
    onMove: (place) => onMove?.(place),
    onClick: (event) => video()?.dispatchEvent(new PointerEvent("click", event)),
  });

  const restyle = ({ size, background, place }: CaptionStyle): void => {
    host.setAttribute("data-size", size);
    host.setAttribute("data-background", background);
    fit();
    mover.show(place);
  };

  const mirror = (player: Element): void => {
    const autohide = player.classList.contains(YOUTUBE_SELECTORS.autohideClass);
    const clear = autohide && player.querySelector(CAPTION_PANEL_TAG) === null;

    host.setAttribute("data-controls", clear ? "hidden" : "shown");
    host.style.setProperty(LIFT_PROPERTY, `${captionsLift(player)}px`);
    host.toggleAttribute("data-ad", player.classList.contains(YOUTUBE_SELECTORS.adShowingClass));
  };

  const attach = (player: Element): void => {
    if (host.parentNode !== player) player.append(host);
  };

  const bind = (): void => {
    const player = doc.querySelector(YOUTUBE_SELECTORS.player);

    if (player === null) return;

    if (binding?.player === player) {
      attach(player);

      return;
    }

    binding?.release();

    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    const observer = new MutationObserver(() => {
      mirror(player);
      attach(player);
    });
    const resizes = new ResizeObserver(() => {
      mirror(player);
      fit();
    });

    for (const type of PLAY_EVENTS) player.addEventListener(type, startLoop, options);
    for (const type of STILL_EVENTS) player.addEventListener(type, render, options);

    observer.observe(player, { attributes: true, attributeFilter: ["class"], childList: true });
    resizes.observe(player);
    binding = {
      player,
      release() {
        listeners.abort();
        observer.disconnect();
        resizes.disconnect();
      },
    };
    attach(player);
    mirror(player);
  };

  const render = (): void => {
    bind();

    const current = video();
    const active = current === undefined ? [] : activeLines(lines, current.currentTime * 1000);
    const pending = translating && active.some((line) => line.pending);
    const key = `${pending}\n${active.map((line) => line.text).join("\n")}`;

    if (key === shown) return;

    shown = key;
    box.replaceChildren(
      ...(pending ? [textElement("status", text.translate("youtube.translating"))] : []),
      ...active.map((line) => textElement("line", line.text)),
    );
    fit();
  };

  const tick = (): void => {
    frame = undefined;
    render();

    if (playing() && lines.length > 0) frame = window.requestAnimationFrame(tick);
  };

  const startLoop = (): void => {
    if (frame !== undefined || lines.length === 0) return;

    frame = window.requestAnimationFrame(tick);
  };

  const stopLoop = (): void => {
    if (frame === undefined) return;

    window.cancelAnimationFrame(frame);
    frame = undefined;
  };

  bind();
  restyle(DEFAULT_CAPTION_STYLE);

  return {
    update(next) {
      lines = next;
      render();

      if (playing()) startLoop();
    },
    clear() {
      lines = [];
      stopLoop();
      render();
    },
    restyle,
    follow(state) {
      translating = state.kind === "translating";
      render();
    },
    nudge: mover.nudge,
    goHome: mover.reset,
    destroy() {
      mover.destroy();
      stopLoop();
      binding?.release();
      binding = undefined;
      host.remove();
    },
  };
}
