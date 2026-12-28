export interface Ground {
  color: string;
  dark: boolean;
}

export type GroundAt = (x: number, y: number) => Ground;

const LIGHT_CANVAS = "rgb(255, 255, 255)";
const DARK_CANVAS = "rgb(18, 18, 18)";
const OPAQUE_ENOUGH = 0.5;
const DARK_BELOW = 0.55;
const NUMBER = /-?\d*\.?\d+(?:e-?\d+)?/g;
const DARK_SCHEME = "(prefers-color-scheme: dark)";
const THEME_ATTRIBUTES = ["class", "style", "data-theme", "data-color-mode", "data-bs-theme"];
const THEME_SETTLE_MS = 300;

function luma([red = 0, green = 0, blue = 0]: number[]): number {
  return 0.299 * red + 0.587 * green + 0.114 * blue;
}

function lightnessOf(color: string, channels: number[]): number {
  if (color.startsWith("rgb")) return luma(channels) / 255;

  if (color.startsWith("color(")) return luma(channels);

  const [lightness = 0] = channels;

  return color.startsWith("ok") ? lightness : lightness / 100;
}

function channelsOf(color: string): number[] {
  return (color.replace(/^color\(\S+/, "").match(NUMBER) ?? []).map(Number);
}

export function groundOf(color: string): Ground {
  return { color, dark: lightnessOf(color, channelsOf(color)) < DARK_BELOW };
}

function isOpaque(color: string): boolean {
  if (color === "" || color === "transparent") return false;

  return (channelsOf(color)[3] ?? 1) >= OPAQUE_ENOUGH;
}

function canvas(): Ground {
  const scheme = getComputedStyle(document.documentElement).colorScheme;
  const dark =
    scheme.includes("dark") &&
    (!scheme.includes("light") || window.matchMedia(DARK_SCHEME).matches);

  return groundOf(dark ? DARK_CANVAS : LIGHT_CANVAS);
}

export const pageGroundAt: GroundAt = (x, y) => {
  const color = document
    .elementsFromPoint(x, y)
    .map((element) => getComputedStyle(element).backgroundColor)
    .find(isOpaque);

  return color === undefined ? canvas() : groundOf(color);
};

export function followGround(
  dot: HTMLElement,
  groundAt: GroundAt,
  signal: AbortSignal,
): () => void {
  let settling: number | undefined;

  const sense = (): void => {
    const { left, top, width, height } = dot.getBoundingClientRect();
    const { color, dark } = groundAt(left + width / 2, top + height / 2);

    dot.style.setProperty("--lambe-dot-ground", color);
    dot.setAttribute("data-ground", dark ? "dark" : "light");
  };

  const senseSoon = (): void => {
    window.clearTimeout(settling);
    settling = window.setTimeout(sense, THEME_SETTLE_MS);
  };

  const themes = new MutationObserver(senseSoon);

  for (const root of [document.documentElement, document.body])
    themes.observe(root, { attributeFilter: THEME_ATTRIBUTES });

  document.addEventListener("scrollend", sense, { signal });
  dot.addEventListener("pointerenter", sense, { signal });
  window.addEventListener("load", sense, { signal });
  window.addEventListener("resize", senseSoon, { signal });
  window.matchMedia(DARK_SCHEME).addEventListener("change", senseSoon, { signal });
  signal.addEventListener("abort", () => {
    window.clearTimeout(settling);
    themes.disconnect();
  });

  return sense;
}

export function isDarkUnder({ x, y, width, height }: DOMRect, groundAt: GroundAt): boolean {
  return groundAt(x + width / 2, y + height / 2).dark;
}
