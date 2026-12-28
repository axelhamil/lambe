import { DomainEvent } from "@lambe/kernel/domain-event";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";

export class AwaitedPassagesChangedEvent extends DomainEvent<{ waiting: BlockId[] }> {}
