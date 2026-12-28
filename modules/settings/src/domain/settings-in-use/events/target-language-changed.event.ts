import { DomainEvent } from "@lambe/kernel/domain-event";

export class TargetLanguageChangedEvent extends DomainEvent<{ target: string }> {}
