import { DomainEvent } from "@lambe/kernel/domain-event";
import type { CaptionStyle } from "../../captions/caption-style";

export class CaptionStyleChangedEvent extends DomainEvent<{ style: CaptionStyle }> {}
