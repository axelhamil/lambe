import { describe, expect, test } from "bun:test";
import { pendingOriginOf, siteLabel } from "./site-rows";

const ORIGIN = "https://example.org";

describe("site rows", () => {
  test("pending_origin_from_the_menu_is_prefilled", () => {
    const pending = pendingOriginOf(`#sites?origin=${encodeURIComponent(`${ORIGIN}/`)}`);

    expect(pending.unwrap()).toBe(ORIGIN);
    expect(pendingOriginOf("#sites?origin=javascript:alert(1)").isNone()).toBe(true);
    expect(pendingOriginOf("#sites").isNone()).toBe(true);
  });

  test("an_http_site_shows_its_scheme_and_an_https_site_only_its_host", () => {
    expect(siteLabel("http://intranet.example:8080")).toBe("http://intranet.example:8080");
    expect(siteLabel(ORIGIN)).toBe("example.org");
  });
});
