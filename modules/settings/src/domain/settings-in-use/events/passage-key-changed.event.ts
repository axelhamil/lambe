import { DomainEvent } from "@lambe/kernel/domain-event";
import type { PassageKey } from "../../pages/passage-key";

export class PassageKeyChangedEvent extends DomainEvent<{ passageKey: PassageKey }> {}
