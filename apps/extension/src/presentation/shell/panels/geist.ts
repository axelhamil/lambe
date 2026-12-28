import cyrillic from "@fontsource-variable/geist/files/geist-cyrillic-wght-normal.woff2?inline";
import latinExtended from "@fontsource-variable/geist/files/geist-latin-ext-wght-normal.woff2?inline";
import latin from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?inline";
import vietnamese from "@fontsource-variable/geist/files/geist-vietnamese-wght-normal.woff2?inline";
import geistCss from "@fontsource-variable/geist/index.css?raw";

const FAMILY = "Geist Variable";

const FACES = {
  cyrillic,
  "latin-ext": latinExtended,
  latin,
  vietnamese,
};

function bytesOf(dataUrl: string): Uint8Array<ArrayBuffer> {
  const encoded = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));

  return Uint8Array.from(encoded, (character) => character.charCodeAt(0));
}

function rangeOf(subset: string): string | undefined {
  const [, face = ""] = geistCss.split(`/* geist-${subset}-wght-normal */`);

  return /unicode-range:\s*([^;]+)/.exec(face)?.[1];
}

export function addGeist(fonts: FontFaceSet): void {
  for (const [subset, dataUrl] of Object.entries(FACES))
    fonts.add(
      new FontFace(FAMILY, bytesOf(dataUrl), {
        weight: "100 900",
        unicodeRange: rangeOf(subset),
      }),
    );
}
