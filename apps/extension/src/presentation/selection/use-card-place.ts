import { type RefObject, useLayoutEffect } from "react";
import { viewport } from "../shell/page/placement";
import { type Anchor, cardPlace } from "./card-place";

function place(card: HTMLElement, anchor: Anchor): void {
  const { side, left, offset, room } = cardPlace(anchor, card.offsetWidth, viewport());

  card.style.left = `${left}px`;
  card.style.top = side === "below" ? `${offset}px` : "auto";
  card.style.bottom = side === "above" ? `${offset}px` : "auto";
  card.style.maxHeight = `${Math.min(room, MAX_HEIGHT)}px`;
}

const MAX_HEIGHT = 440;

export function useCardPlace(card: RefObject<HTMLElement | null>, anchor: () => Anchor): void {
  useLayoutEffect(() => {
    const listeners = new AbortController();
    const { signal } = listeners;
    const follow = (): void => {
      if (card.current !== null) place(card.current, anchor());
    };

    follow();
    window.addEventListener("scroll", follow, { capture: true, passive: true, signal });
    window.addEventListener("resize", follow, { signal });

    return () => listeners.abort();
  }, [card, anchor]);
}
