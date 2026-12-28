import type { Option } from "@lambe/kernel/option";
import type { ModelMemory } from "@lambe/translation/application/ports/model-memory";
import type { LeaseTarget } from "../../domain/model-lease/model-lease";

export type MemoryOf = (target: LeaseTarget) => Option<ModelMemory>;

export interface LeaseClock {
  now(): number;
  pause(ms: number): Promise<void>;
}
