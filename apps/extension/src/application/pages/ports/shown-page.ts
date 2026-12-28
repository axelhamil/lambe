import type { Option } from "@lambe/kernel/option";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";

export interface PagePoint {
  x: number;
  y: number;
}

export interface ShownPage {
  isOriginal(): boolean;
  isTranslated(): boolean;
  leavesTextOut(): boolean;
  brief(): PageBrief;
  warmUp(): void;
  open(): Promise<void>;
  toggle(): Promise<void>;
  retranslate(): Promise<void>;
  translateMenus(): Promise<void>;
  retry(): Promise<void>;
  outdate(): void;
  changeTarget(target: LanguageCode): void;
  changeView(isBilingual: boolean): void;
  passageAt(point: PagePoint): Option<BlockId>;
  togglePassage(id: BlockId): void;
}
