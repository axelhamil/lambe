import type { AccessNeeds } from "../../domain/access-needs";

export interface AccessRules {
  current(): Promise<AccessNeeds>;
}
