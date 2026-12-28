interface Box {
  width: number;
  height: number;
}

interface Anchor {
  left: number;
  right: number;
  top: number;
}

interface FloatPlace {
  left: number;
  top: number;
  origin: "left" | "right";
}

const EDGE_GAP = 8;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(Math.max(min, max), value));
}

export function viewport(): Box {
  const layout = document.scrollingElement;

  return {
    width: layout?.clientWidth || window.innerWidth,
    height: layout?.clientHeight || window.innerHeight,
  };
}

export function opensRight(anchor: Omit<Anchor, "top">, view: Box = viewport()): boolean {
  return (anchor.left + anchor.right) / 2 < view.width / 2;
}

export function floatPlace(anchor: Anchor, box: Box, view: Box): FloatPlace {
  const onTheRight = opensRight(anchor, view);
  const left = onTheRight ? anchor.right + EDGE_GAP : anchor.left - box.width - EDGE_GAP;

  return {
    left: clamp(left, EDGE_GAP, view.width - box.width - EDGE_GAP),
    top: clamp(anchor.top, EDGE_GAP, view.height - box.height - EDGE_GAP),
    origin: onTheRight ? "left" : "right",
  };
}

export function placeBeside(anchor: Anchor, float: HTMLElement): void {
  const box = { width: float.offsetWidth, height: float.offsetHeight };
  const { left, top, origin } = floatPlace(anchor, box, viewport());

  float.style.left = `${left}px`;
  float.style.top = `${top}px`;
  float.style.transformOrigin = `${origin} ${anchor.top - top}px`;
}
