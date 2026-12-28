import { DomainEvent } from "@lambe/kernel/domain-event";
import type { GlossaryEntry } from "../../glossary/glossary";

export interface TranslationRecipeChange {
  model: string;
  glossary: GlossaryEntry[];
  previousGlossary: GlossaryEntry[];
}

export class TranslationRecipeChangedEvent extends DomainEvent<TranslationRecipeChange> {}
