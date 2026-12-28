import type { Option } from "@lambe/kernel/option";
import type { Result } from "@lambe/kernel/result";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import type { Surroundings } from "@lambe/translation/domain/contract/surroundings";
import type { ProximityRank } from "@lambe/translation/domain/dispatch/translation-queue";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { Block } from "@lambe/translation/domain/text/block";
import type { BlockTranslation } from "@lambe/translation/domain/text/block-translation";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { SurfaceView } from "../../domain/translation/surface-view";

export interface SurfaceListener {
  onBlocks(blocks: Block[]): void;
  onProximity(id: BlockId, rank: Option<ProximityRank>): void;
  onDetached(ids: BlockId[]): void;
}

export interface PageSurface {
  readBrief(): PageBrief;
  readSurroundings(id: BlockId): Surroundings;
  scan(): Block[];
  watch(listener: SurfaceListener): () => void;
  commit(translation: BlockTranslation): Result<void, { code: "BLOCK_DETACHED" }>;
  draft(translation: BlockTranslation): void;
  revert(id: BlockId): void;
  show(view: SurfaceView): void;
  pair(translation: Option<LanguageCode>): void;
  showPassage(id: BlockId, view: SurfaceView): void;
}
