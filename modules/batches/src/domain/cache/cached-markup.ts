import { parseMarkup, toMarkup } from "@lambe/translation/domain/text/markup";
import { withoutAddedStop } from "../repair/added-stop";
import { keepNoBreakEdges } from "../repair/no-break-edges";

export function cachedMarkup(source: string, cached: string): string {
  return parseMarkup(source)
    .flatMap((nodes) =>
      parseMarkup(cached).map((translated) =>
        toMarkup(keepNoBreakEdges(nodes, withoutAddedStop(nodes, translated))),
      ),
    )
    .unwrapOr(cached);
}
