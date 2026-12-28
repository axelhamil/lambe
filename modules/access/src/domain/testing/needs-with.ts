import type { AccessNeeds } from "../access-needs";

const NOTHING_CHOSEN: AccessNeeds = {
  bubbleEverywhere: true,
  youtube: true,
  sites: [],
  provider: { baseUrl: "http://localhost:11434" },
};

export function needsWith(change: Partial<AccessNeeds>): AccessNeeds {
  return { ...NOTHING_CHOSEN, ...change };
}
