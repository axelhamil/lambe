import type { CaptionPlace } from "@lambe/settings/domain/captions/caption-style";
import { clamp } from "../../shell/page/placement";

export type Direction = "left" | "up" | "down" | "right";

export type HeldEdge = "top" | "bottom";

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export const HOME_PLACE: CaptionPlace = { x: 0.5, y: 0.98 };

const MIDDLE = 0.5;
const STEP = 0.02;
const PRECISION = 10_000;

function share(length: number, whole: number): number {
  if (whole <= 0) return 0;

  return clamp(Math.round((length / whole) * PRECISION) / PRECISION, 0, 1);
}

function within(start: number, length: number, room: number): number {
  return clamp(start, 0, room - length);
}

export function heldEdge({ y }: CaptionPlace): HeldEdge {
  return y < MIDDLE ? "top" : "bottom";
}

export function placeOf(box: Box, player: Size): CaptionPlace {
  const left = within(box.left, box.width, player.width);
  const top = within(box.top, box.height, player.height);
  const low = top + box.height / 2 >= player.height * MIDDLE;

  return {
    x: share(left + box.width / 2, player.width),
    y: share(low ? top + box.height : top, player.height),
  };
}

function boxAt(place: CaptionPlace, size: Size, player: Size): Box {
  const held = place.y * player.height;
  const top = heldEdge(place) === "top" ? held : held - size.height;

  return {
    ...size,
    left: within(place.x * player.width - size.width / 2, size.width, player.width),
    top: within(top, size.height, player.height),
  };
}

export function stepFrom(
  place: CaptionPlace,
  direction: Direction,
  shown: Box,
  player: Size,
): CaptionPlace {
  const rest = boxAt(place, shown, player);
  const across = STEP * player.width;
  const along = STEP * player.height;

  if (direction === "left") return placeOf({ ...rest, left: rest.left - across }, player);

  if (direction === "right") return placeOf({ ...rest, left: rest.left + across }, player);

  if (direction === "down")
    return placeOf({ ...rest, top: Math.max(rest.top, shown.top) + along }, player);

  return placeOf({ ...rest, top: Math.min(rest.top, shown.top) - along }, player);
}
