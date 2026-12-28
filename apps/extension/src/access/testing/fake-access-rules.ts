import type { AccessNeeds } from "../access-needs";
import type { AccessRules } from "../access-rules";

const NOTHING_CHOSEN: AccessNeeds = {
  bubbleEverywhere: true,
  youtube: true,
  sites: [],
  provider: { baseUrl: "http://localhost:11434" },
};

export function needsWith(change: Partial<AccessNeeds>): AccessNeeds {
  return { ...NOTHING_CHOSEN, ...change };
}

export function fakeAccessRules(change: Partial<AccessNeeds> = {}) {
  const needs = needsWith(change);
  const rules: AccessRules = { current: async () => needs };

  return { rules, stored: () => needs };
}
