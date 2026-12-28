import { DomainEvent } from "@lambe/kernel/domain-event";

export class TargetLanguageChosenEvent extends DomainEvent<{ target: string }> {}
