import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import {
  NO_SURROUNDINGS,
  type Surroundings,
} from "@lambe/translation/domain/contract/surroundings";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { Block } from "@lambe/translation/domain/text/block";
import type { BlockTranslation } from "@lambe/translation/domain/text/block-translation";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { SurfaceView } from "../../domain/translation/surface-view";
import type { PageSurface, SurfaceListener } from "../ports/page-surface";

export class InMemoryPageSurface implements PageSurface {
  public readonly listeners: SurfaceListener[] = [];
  public readonly translations = new Map<string, BlockTranslation>();
  public readonly passageViews = new Map<string, SurfaceView>();
  public readonly surroundings = new Map<string, Surroundings>();
  public view: SurfaceView = "original";
  public paired: Option<LanguageCode> = Option.none();

  public constructor(
    public brief: PageBrief,
    private readonly blocks: Block[],
  ) {}

  public readBrief(): PageBrief {
    return this.brief;
  }

  public readSurroundings(id: BlockId): Surroundings {
    return this.surroundings.get(id.value) ?? NO_SURROUNDINGS;
  }

  public scan(): Block[] {
    return this.blocks;
  }

  public watch(listener: SurfaceListener): () => void {
    this.listeners.push(listener);

    return () => {
      this.listeners.splice(this.listeners.indexOf(listener), 1);
    };
  }

  public commit(translation: BlockTranslation): Result<void, { code: "BLOCK_DETACHED" }> {
    this.translations.set(translation.blockId.value, translation);

    return Result.ok();
  }

  public draft(translation: BlockTranslation): void {
    this.commit(translation);
  }

  public revert(id: BlockId): void {
    this.translations.delete(id.value);
  }

  public showPassage(id: BlockId, view: SurfaceView): void {
    this.passageViews.set(id.value, view);
  }

  public pair(translation: Option<LanguageCode>): void {
    this.paired = translation;
  }

  public show(view: SurfaceView): void {
    this.view = view;
  }
}
