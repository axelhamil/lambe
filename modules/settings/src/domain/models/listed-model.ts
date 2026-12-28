import { Option } from "@lambe/kernel/option";
import type { ProviderSettings } from "../settings";

const IMPLICIT_TAG = ":latest";

const withTag = (model: string): string =>
  model.includes(":") ? model : `${model}${IMPLICIT_TAG}`;

function sameModel(kind: ProviderSettings["kind"], listed: string, wanted: string): boolean {
  if (kind !== "ollama") return listed === wanted;

  return withTag(listed) === withTag(wanted);
}

export function listedModel(
  kind: ProviderSettings["kind"],
  models: string[],
  wanted: string,
): Option<string> {
  const model = wanted.trim();

  return Option.fromNullable(models.find((listed) => sameModel(kind, listed, model)));
}
