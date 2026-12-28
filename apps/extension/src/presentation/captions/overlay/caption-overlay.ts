import type { CaptionDisplay } from "@lambe/captions/application/ports/caption-display";
import { activeLines, type CaptionLine } from "@lambe/captions/domain/playback/caption-timeline";
import { YOUTUBE_SELECTORS } from "@lambe/captions/infrastructure/youtube/surface/youtube-selectors";
import {
  type CaptionPlace,
  type CaptionStyle,
  DEFAULT_CAPTION_STYLE,
} from "@lambe/settings/domain/captions/caption-style";
import {
  CAPTION_PANEL_TAG,
  captionsLift,
  changingControls,
  controlsShown,
  FAILURE_NOTICE_TAG,
  noticeDrop,
} from "../player/controls-lift";
import { type PlayerStage, playerStage, setOn } from "../player/player-stage";
import { mountCaptionMover } from "./caption-mover";
import overlayCss from "./caption-overlay.css?raw";
import type { Direction } from "./caption-place";

export interface CaptionOverlay extends CaptionDisplay {
  restyle(style: CaptionStyle): void;
  nudge(direction: Direction): void;
  goHome(): void;
  destroy(): void;
}

interface Binding {
  player: Element;
  follow(stage: PlayerStage): void;
  release(): void;
}

const HOST_TAG = "lambe-captions";
const PLAY_EVENTS = ["play", "playing"];
const STILL_EVENTS = ["pause", "seeked"];
const LIFT_PROPERTY = "--lambe-controls-lift";
const DROP_PROPERTY = "--lambe-notice-drop";
const FIT_PROPERTY = "--lambe-caption-fit";
const PANELS = `${CAPTION_PANEL_TAG}, ${FAILURE_NOTICE_TAG}`;
const AD_CLASS = "lambe-ad";
const WIDEST_SHARE = 0.98;

export function mountCaptionOverlay(
  doc: Document,
  onMove?: (place: CaptionPlace | undefined) => void,
): CaptionOverlay {
  const host = doc.createElement(HOST_TAG);
  const root = host.attachShadow({ mode: "open" });
  const style = doc.createElement("style");
  const box = doc.createElement("div");
  let lines: CaptionLine[] = [];
  let shown = "";
  let awaited = new Set<string>();
  let frame: number | undefined;
  let binding: Binding | undefined;

  const lineElement = (line: CaptionLine): HTMLDivElement => {
    const element = doc.createElement("div");

    element.className = "line";
    element.classList.toggle("arrived", line.translated && awaited.has(line.original));
    element.textContent = line.text;

    return element;
  };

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

  const clickBelow = (click: PointerEvent): void => {
    const stage = playerStage(doc);
    const controls = stage?.page === "embed" ? changingControls(stage) : null;

    (controls ?? video())?.dispatchEvent(click);
  };

  const mover = mountCaptionMover(host, box, {
    onMove: (place) => onMove?.(place),
    onClick: (event) => clickBelow(new PointerEvent("click", event)),
  });

  const restyle = ({ size, background, place }: CaptionStyle): void => {
    host.setAttribute("data-size", size);
    host.setAttribute("data-background", background);
    fit();
    mover.show(place);
  };

  const mirror = (stage: PlayerStage): void => {
    const { page, player, element } = stage;
    const panelOpen = page === "watch" && player.querySelector(CAPTION_PANEL_TAG) !== null;

    host.setAttribute("data-controls", controlsShown(stage) || panelOpen ? "shown" : "hidden");
    host.style.setProperty(LIFT_PROPERTY, `${captionsLift(stage)}px`);
    host.style.setProperty(DROP_PROPERTY, `${noticeDrop(stage)}px`);

    const adShowing = player.classList.contains(YOUTUBE_SELECTORS.adShowingClass);

    host.toggleAttribute("data-ad", adShowing);

    if (element !== player) element.classList.toggle(AD_CLASS, adShowing);
  };

  const watchStage = (stage: PlayerStage): Binding => {
    const { player, element } = stage;
    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    let current = stage;
    let controls: Element | null = null;
    const changes = { attributes: true, attributeFilter: ["class"] };
    const resizes = new ResizeObserver(() => {
      mirror(current);
      fit();
    });
    const observer = new MutationObserver(() => {
      mirror(current);
      setOn(current, host);

      for (const panel of element.querySelectorAll(PANELS)) resizes.observe(panel);
    });

    for (const type of PLAY_EVENTS) player.addEventListener(type, startLoop, options);
    for (const type of STILL_EVENTS) player.addEventListener(type, render, options);

    for (const watched of new Set([player, element]))
      observer.observe(watched, { ...changes, childList: true });

    resizes.observe(player);

    return {
      player,
      follow(next) {
        current = next;
        setOn(next, host);

        const found = changingControls(next);

        if (found === controls) return;

        if (controls !== null) resizes.unobserve(controls);

        controls = found;
        mirror(next);

        if (found === null) return;

        observer.observe(found, changes);
        resizes.observe(found);
      },
      release() {
        listeners.abort();
        element.classList.remove(AD_CLASS);
        observer.disconnect();
        resizes.disconnect();
      },
    };
  };

  const bind = (): void => {
    const stage = playerStage(doc);

    if (stage === undefined) return;

    if (binding?.player !== stage.player) {
      binding?.release();
      binding = watchStage(stage);
      mirror(stage);
    }

    binding.follow(stage);
  };

  const render = (): void => {
    bind();

    const current = video();
    const active = current === undefined ? [] : activeLines(lines, current.currentTime * 1000);
    const key = active.map((line) => line.text).join("\n");

    if (key === shown) return;

    shown = key;
    box.replaceChildren(...active.map(lineElement));
    awaited = new Set(active.filter((line) => line.pending).map((line) => line.original));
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
