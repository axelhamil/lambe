import { z } from "zod/mini";
import type { LeaseStore } from "../../application/ports/lease-store";
import { type ModelLease, modelLeaseSchema } from "../../domain/model-lease/model-lease";

const LEASES_KEY = "lambe:model-leases";

const leasesSchema = z.array(modelLeaseSchema);

interface SessionArea {
  get(keys: string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export class SessionLeaseStore implements LeaseStore {
  public constructor(private readonly area: SessionArea) {}

  public async load(): Promise<ModelLease[]> {
    const items = await this.area.get([LEASES_KEY]);
    const parsed = leasesSchema.safeParse(items[LEASES_KEY]);

    return parsed.success ? parsed.data : [];
  }

  public async save(leases: ModelLease[]): Promise<void> {
    await this.area.set({ [LEASES_KEY]: leases });
  }
}
