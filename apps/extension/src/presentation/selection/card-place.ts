import { clamp } from "../shell/page/placement";

export interface Anchor {
  left: number;
  top: number;
  bottom: number;
}

interface View {
  width: number;
  height: number;
}

export interface CardPlace {
  side: "above" | "below";
  left: number;
  offset: number;
  room: number;
}

const EDGE = 8;

const GAP = 8;

const LEAST_ROOM = 240;

export function cardPlace(anchor: Anchor, width: number, view: View): CardPlace {
  const below = view.height - anchor.bottom;
  const side = below >= LEAST_ROOM + GAP + EDGE || below >= anchor.top ? "below" : "above";
  const wanted = side === "below" ? anchor.bottom + GAP : view.height - anchor.top + GAP;
  const offset = clamp(wanted, EDGE, view.height - EDGE - LEAST_ROOM);

  return {
    side,
    left: clamp(anchor.left, EDGE, view.width - width - EDGE),
    offset,
    room: view.height - EDGE - offset,
  };
}
