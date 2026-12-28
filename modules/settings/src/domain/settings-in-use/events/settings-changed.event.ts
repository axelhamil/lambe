import { DomainEvent } from "@lambe/kernel/domain-event";
import type { Settings } from "../../settings";

export class SettingsChangedEvent extends DomainEvent<{ settings: Settings }> {}
