import { describe, expect, test } from "bun:test";
import { bubbleEverywhereState, lacksSiteAccess } from "./access-state";
import { OPTIONAL_HOSTS } from "./hosts";
import { needsWith } from "./testing/needs-with";

const ORIGIN = "https://example.org";

describe("access state", () => {
  test("revoked_permission_is_reported_not_hidden", () => {
    const needs = needsWith({ bubbleEverywhere: true });

    expect(bubbleEverywhereState(needs, [])).toEqual({ on: true, permissionMissing: true });
    expect(lacksSiteAccess(ORIGIN, [])).toBe(true);
    expect(bubbleEverywhereState(needs, OPTIONAL_HOSTS).permissionMissing).toBe(false);
    expect(lacksSiteAccess(ORIGIN, OPTIONAL_HOSTS)).toBe(false);
  });
});
