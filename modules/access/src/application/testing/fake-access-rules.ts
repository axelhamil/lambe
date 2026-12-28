import type { AccessNeeds } from "../../domain/access-needs";
import { needsWith } from "../../domain/testing/needs-with";
import type { AccessRules } from "../ports/access-rules";

export function fakeAccessRules(change: Partial<AccessNeeds> = {}) {
  const needs = needsWith(change);
  const rules: AccessRules = { current: async () => needs };

  return { rules, stored: () => needs };
}
