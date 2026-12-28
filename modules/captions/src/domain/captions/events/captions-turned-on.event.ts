import { DomainEvent } from "@lambe/kernel/domain-event";

export type StartedBy = "user" | "rule";

export class CaptionsTurnedOnEvent extends DomainEvent<{ startedBy: StartedBy }> {}
