import type { ModelLease } from "../../domain/model-lease/model-lease";

export interface LeaseStore {
  load(): Promise<ModelLease[]>;
  save(leases: ModelLease[]): Promise<void>;
}
