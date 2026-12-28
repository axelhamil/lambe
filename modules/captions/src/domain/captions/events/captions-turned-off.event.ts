import { DomainEvent } from "@lambe/kernel/domain-event";

export class CaptionsTurnedOffEvent extends DomainEvent<{ byUser: boolean }> {}
