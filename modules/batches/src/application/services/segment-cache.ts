import type { TranslationProvider } from "@lambe/translation/application/ports/translation-provider";
import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import type { CachePolicy } from "@lambe/translation/domain/contract/cache-policy";
import type { SegmentRequest } from "@lambe/translation/domain/contract/segment";
import { cacheKey } from "../../domain/cache/cache-key";
import { cacheScopeOf } from "../../domain/cache/cache-scope";
import { entriesIn, type GlossaryEntry, glossaryIdOf } from "../../domain/glossary/glossary";
import { guidelinesIdOf } from "../../domain/prompt/guidelines";
import { promptVersionOf } from "../../domain/prompt/prompt-version";
import { alikeSegments, type SegmentGroup } from "../../domain/segment/segment-group";
import type { Hasher } from "../ports/hasher";
import type { TranslationCache } from "../ports/translation-cache";

export class SegmentCache {
  private readonly guidelinesId: Promise<string>;

  public constructor(
    private readonly cache: TranslationCache,
    private readonly hasher: Hasher,
    private readonly model: Pick<TranslationProvider, "id" | "model">,
    guidelines: string,
  ) {
    this.guidelinesId = guidelinesIdOf(guidelines, hasher);
  }

  public groupsOf(request: BatchRequest, glossary: GlossaryEntry[]): Promise<SegmentGroup[]> {
    return Promise.all(
      alikeSegments(request.segments).flatMap((segments) => {
        const [first] = segments;

        return first === undefined ? [] : [this.groupOf(first, segments, request, glossary)];
      }),
    );
  }

  public async read(groups: SegmentGroup[], policy: CachePolicy): Promise<Map<string, string>> {
    if (policy === "refresh" || groups.length === 0) return new Map();

    return this.cache.getMany(groups.map(({ key }) => key));
  }

  public write({ key }: SegmentGroup, markup: string): Promise<void> {
    return this.cache.setMany(new Map([[key, markup]]));
  }

  private async groupOf(
    first: SegmentRequest,
    segments: SegmentRequest[],
    request: BatchRequest,
    glossary: GlossaryEntry[],
  ): Promise<SegmentGroup> {
    return {
      key: await this.keyOf(first, request, glossary),
      markup: first.markup,
      shortening: first.shortening,
      ids: segments.map(({ id }) => id),
    };
  }

  private async keyOf(
    { markup, shortening }: SegmentRequest,
    request: BatchRequest,
    glossary: GlossaryEntry[],
  ): Promise<string> {
    const guidelinesId = await this.guidelinesId;

    return this.hasher.sha256Hex(
      cacheKey({
        sourceMarkup: markup,
        source: request.source,
        target: request.target,
        scope: cacheScopeOf(request.brief),
        providerId: this.model.id,
        model: this.model.model,
        promptVersion: promptVersionOf(request.brief, guidelinesId),
        shortening,
        glossaryId: glossaryIdOf(entriesIn(glossary, [markup])),
      }),
    );
  }
}
