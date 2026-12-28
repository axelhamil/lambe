const ENTITY_PATTERN = /&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([a-zA-Z][a-zA-Z0-9]*));/g;

const MAX_CODE_POINT = 0x10ffff;

const NAMED_ENTITIES: ReadonlyMap<string, string> = new Map([
  ["amp", "&"],
  ["lt", "<"],
  ["gt", ">"],
  ["quot", '"'],
  ["apos", "'"],
  ["nbsp", " "],
]);

export function escapeText(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function decodeEntity(
  decimal: string | undefined,
  hex: string | undefined,
  name: string | undefined,
): string | undefined {
  if (name !== undefined) return NAMED_ENTITIES.get(name);

  const codePoint = decimal === undefined ? Number.parseInt(hex ?? "", 16) : Number(decimal);

  if (!Number.isInteger(codePoint) || codePoint > MAX_CODE_POINT) return undefined;

  return String.fromCodePoint(codePoint);
}

export function decodeEntities(raw: string, onUnknown?: (entity: string) => void): string {
  return raw.replace(ENTITY_PATTERN, (entity, decimal, hex, name) => {
    const decoded = decodeEntity(decimal, hex, name);

    if (decoded === undefined) onUnknown?.(entity);

    return decoded ?? entity;
  });
}
