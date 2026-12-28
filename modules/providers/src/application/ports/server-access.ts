import type { Result } from "@lambe/kernel/result";

export interface OriginDenied {
  code: "ORIGIN_DENIED";
  origin: string;
}

export interface ServerAccess {
  open(baseUrl: string): Promise<Result<void, OriginDenied>>;
  isOpen(baseUrl: string): Promise<boolean>;
}
