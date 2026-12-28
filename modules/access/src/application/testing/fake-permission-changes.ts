import type { AccessNeeds } from "../../domain/access-needs";
import { PermissionChanges } from "../services/permission-changes";
import { fakeAccessRules } from "./fake-access-rules";
import { fakeHostAccess } from "./fake-host-access";

export function fakePermissionChanges(needs: Partial<AccessNeeds> = {}, grants = true) {
  const { access } = fakeHostAccess({ grants });
  const { rules, change, stored } = fakeAccessRules(needs);

  return { access, rules, change, stored, permissions: new PermissionChanges(rules, access) };
}
