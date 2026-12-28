import type { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "../language/value-objects/language-code.vo";
import type { InlineNode } from "./inline-node";
import type { BlockId } from "./value-objects/block-id.vo";

export type TranslatedRole = "main" | "side" | "menu";

export type BlockRole = TranslatedRole | "never";

export interface Block {
  id: BlockId;
  nodes: InlineNode[];
  role: BlockRole;
  language: Option<LanguageCode>;
}
