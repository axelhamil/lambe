import type { Block } from "@lambe/translation/domain/text/block";
import type { CommentAffix } from "./code-comment";

export interface ReadBlock {
  block: Block;
  scope: Node[];
  atoms: Map<number, Node>;
  groups: Map<number, Element>;
  carriers: Map<Node, Node>;
  inert: Set<Text>;
  textNodes: Text[];
  commentAffixes: Map<Text, CommentAffix>;
}
