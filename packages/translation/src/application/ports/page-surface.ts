import type { Option } from "@lambe/kernel/option";
import type { Result } from "@lambe/kernel/result";
import type { Block } from "../../domain/block/block";
import type { BlockTranslation } from "../../domain/block/block-translation";
import type { BlockId } from "../../domain/block/value-objects/block-id.vo";
import type { LanguageCode } from "../../domain/language/value-objects/language-code.vo";
import type { PageBrief } from "../../domain/page/page-brief";
import type { Surroundings } from "../../domain/page/surroundings";
import type { ProximityRank } from "../../domain/queue/translation-queue";

export type SurfaceView = "original" | "translated";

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
