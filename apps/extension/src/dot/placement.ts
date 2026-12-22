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

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(Math.max(min, max), value));
}

export function viewport(): Box {
  const layout = document.scrollingElement ?? document.documentElement;

  return {
    width: layout.clientWidth || window.innerWidth,
    height: layout.clientHeight || window.innerHeight,
  };
}

export function floatPlace(anchor: Anchor, box: Box, view: Box): FloatPlace {
  const opensRight = (anchor.left + anchor.right) / 2 < view.width / 2;
  const left = opensRight ? anchor.right + EDGE_GAP : anchor.left - box.width - EDGE_GAP;

  return {
    left: clamp(left, EDGE_GAP, view.width - box.width - EDGE_GAP),
    top: clamp(anchor.top, EDGE_GAP, view.height - box.height - EDGE_GAP),
    origin: opensRight ? "left" : "right",
  };
}

export function placeBeside(anchor: Anchor, float: HTMLElement): void {
  const box = { width: float.offsetWidth, height: float.offsetHeight };
  const { left, top, origin } = floatPlace(anchor, box, viewport());

  float.style.setProperty("--lambe-float-left", `${left}px`);
  float.style.setProperty("--lambe-float-top", `${top}px`);
  float.style.setProperty("--lambe-float-origin", `${origin} ${anchor.top - top}px`);
}
