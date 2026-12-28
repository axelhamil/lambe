import { describe, expect, test } from "bun:test";
import { shadowCss } from "./shadow-css";

describe("shadow css", () => {
  test("sizes_do_not_follow_the_root_font_size_of_the_page", () => {
    expect(shadowCss(".a{padding:.25rem 1.5rem;--trem:2px}")).toContain(
      ".a{padding:4px 24px;--trem:2px}",
    );
  });

  test("a_class_named_after_a_size_keeps_its_name", () => {
    expect(shadowCss(String.raw`.min-w-\[8rem\]{min-width:8rem}`)).toContain(
      String.raw`.min-w-\[8rem\]{min-width:128px}`,
    );
  });

  test("registered_properties_keep_their_initial_value_inside_a_shadow_root", () => {
    const css = shadowCss(
      '@property --tw-a{syntax:"*";inherits:false;initial-value:0 0 #0000}@property --tw-b{syntax:"*";inherits:false}',
    );

    expect(css).toBe(
      "@layer properties{*,::before,::after,::backdrop{--tw-a:0 0 #0000;--tw-b:initial}}",
    );
  });
});
