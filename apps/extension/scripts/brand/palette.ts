import { resolve } from "node:path";

const PALETTE_PATH = resolve(import.meta.dir, "../../src/presentation/shell/brand/palette.css");

type PaletteRole = "lit" | "plate" | "glyph" | "alarm";

interface ThemedColor {
  light: string;
  dark: string;
}

export type Palette = Record<PaletteRole, ThemedColor>;

export async function readPaletteCss(): Promise<string> {
  return Bun.file(PALETTE_PATH).text();
}

export async function readPalette(): Promise<Palette> {
  const css = await readPaletteCss();
  const color = (role: PaletteRole): ThemedColor => {
    const [, light, dark] =
      new RegExp(`--lambe-${role}: light-dark\\((#\\w{6}), (#\\w{6})\\);`).exec(css) ?? [];

    if (light === undefined || dark === undefined) {
      throw new Error(`Missing --lambe-${role} in ${PALETTE_PATH}.`);
    }

    return { light, dark };
  };

  return {
    lit: color("lit"),
    plate: color("plate"),
    glyph: color("glyph"),
    alarm: color("alarm"),
  };
}
