import type { Option } from "@lambe/kernel/option";
import type { Result } from "@lambe/kernel/result";
import type { PageBrief } from "../../domain/contract/content-brief";
import type { Surroundings } from "../../domain/contract/surroundings";
import type { ProximityRank } from "../../domain/dispatch/translation-queue";
import type { LanguageCode } from "../../domain/language/value-objects/language-code.vo";
import type { Block } from "../../domain/text/block";
import type { BlockTranslation } from "../../domain/text/block-translation";
import type { BlockId } from "../../domain/text/value-objects/block-id.vo";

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
