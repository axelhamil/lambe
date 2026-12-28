import { describe, expect, test } from "bun:test";
import { LOCAL_HOSTS, OPTIONAL_HOSTS, YOUTUBE_HOSTS } from "./hosts";

describe("permissions", () => {
  test("local_hosts_have_no_port", () => {
    expect(LOCAL_HOSTS.length).toBeGreaterThan(0);

    for (const host of LOCAL_HOSTS) {
      expect(host).toMatch(/^http:\/\/[^/:]+\/\*$/);
    }
  });

  test("youtube_matches_can_be_requested_from_the_optional_hosts", () => {
    for (const pattern of YOUTUBE_HOSTS) {
      const scheme = pattern.slice(0, pattern.indexOf("://"));

      expect(OPTIONAL_HOSTS).toContain(`${scheme}://*/*`);
    }
  });
});
