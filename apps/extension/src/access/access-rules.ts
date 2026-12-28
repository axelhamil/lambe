import type { AccessNeeds } from "./access-needs";

export interface AccessRules {
  current(): Promise<AccessNeeds>;
}
