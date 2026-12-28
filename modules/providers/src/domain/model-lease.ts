import { z } from "zod/mini";

export const modelLeaseSchema = z.object({
  target: z.object({
    kind: z.enum(["ollama", "openai-compatible"]),
    baseUrl: z.string(),
    model: z.string(),
    timeoutMs: z.number(),
  }),
  contextTokens: z.number(),
  expiresAt: z.number(),
  released: z.boolean(),
});

export type ModelLease = z.infer<typeof modelLeaseSchema>;

export type LeaseTarget = ModelLease["target"];

export interface LeaseStore {
  load(): Promise<ModelLease[]>;
  save(leases: ModelLease[]): Promise<void>;
}

export function leaseKey({ kind, baseUrl, model }: LeaseTarget): string {
  return JSON.stringify([kind, baseUrl, model]);
}
