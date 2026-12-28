import { DomainEvent } from "@lambe/kernel/domain-event";
import type { DotPlace } from "../../pages/dot-place";

export class DotPlaceChangedEvent extends DomainEvent<{ dotPlace: DotPlace }> {}
