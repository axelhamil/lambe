import { Option } from "@lambe/kernel/option";
import type { BlockRole, TranslatedRole } from "@lambe/translation/domain/text/block";

export function translatedRoleOf(role: BlockRole, menusAsked: boolean): Option<TranslatedRole> {
  if (role !== "never") return Option.some(role);

  return menusAsked ? Option.some("menu") : Option.none();
}

export function isMenu(role: BlockRole): boolean {
  return role === "menu" || role === "never";
}
