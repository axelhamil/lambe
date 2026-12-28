import type { Result } from "@lambe/kernel/result";
import type { Server } from "../../domain/server";

export interface ServerNotSaved {
  code: "SETTINGS_INVALID" | "SETTINGS_FROM_NEWER_VERSION";
  issues: string[];
}

export interface SavedServer {
  current(): Promise<Server>;
  save(server: Server): Promise<Result<unknown, ServerNotSaved>>;
}

export interface ServerKeys {
  setApiKey(apiKey: string, origin: string): Promise<void>;
  clear(): Promise<void>;
}
