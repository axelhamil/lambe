const PROPERTY_RULE = /@property\s+(--[\w-]+)\s*\{([^}]*)\}/g;

const INITIAL_VALUE = /initial-value:\s*([^;}]+)/;

const REM = /(\d*\.?\d+)rem\b(?!\\)/g;

const PX_PER_REM = 16;

const EVERYTHING = "*,::before,::after,::backdrop";

function propertyDefaults(css: string): string {
  const defaults = [...css.matchAll(PROPERTY_RULE)].map(
    ([, name = "", body = ""]) => `${name}:${INITIAL_VALUE.exec(body)?.[1] ?? "initial"}`,
  );

  return `@layer properties{${EVERYTHING}{${defaults.join(";")}}}`;
}

export function shadowCss(css: string): string {
  const rules = css.replaceAll(PROPERTY_RULE, "");
  const inPixels = rules.replaceAll(REM, (_rem, size) => `${Number(size) * PX_PER_REM}px`);

  return `${propertyDefaults(css)}${inPixels}`;
}
