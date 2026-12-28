import { describe, expect, test } from "bun:test";
import { restoreKept, typedLinesOf } from "./typed-lines";

const written = (text: string, translate: (markup: string) => string): string =>
  typedLinesOf(text)
    .map(({ before, markup, kept, text: own }) => {
      const translated = markup === "" ? own : restoreKept(translate(markup), kept).unwrapOr(own);

      return `${before}${translated}`;
    })
    .join("");

const inCapitals = (markup: string): string =>
  markup.replaceAll(/<x\d+\/>|[^<]+/g, (part) =>
    part.startsWith("<") ? part : part.toUpperCase(),
  );

describe("typed text", () => {
  test.each([
    ["run `npm test` first", "RUN `npm test` FIRST"],
    ["see https://a.dev/wiki/Foo_(bar).", "SEE https://a.dev/wiki/Foo_(bar)."],
    ["read [the guide](https://a.dev/guide) now", "READ [THE GUIDE](https://a.dev/guide) NOW"],
    ["read [the guide](docs/guide.md) now", "READ [THE GUIDE](docs/guide.md) NOW"],
    ["thanks @alice-b, and @org/team.", "THANKS @alice-b, AND @org/team."],
    ["write to me@example.com today", "WRITE TO me@example.com TODAY"],
    ["well done :tada:", "WELL DONE :tada:"],
    ["at 10:30:45 & later", "AT 10:30:45 &AMP; LATER".replace("&AMP;", "&")],
  ])("keeps_code_links_and_mentions: %s", (text, expected) => {
    expect(written(text, (markup) => inCapitals(markup).replaceAll("&AMP;", "&amp;"))).toBe(
      expected,
    );
  });

  test.each([
    ["one endless word", "a".repeat(100_000)],
    ["endless blanks", `a${" ".repeat(50_000)}b`],
  ])("does_not_freeze_the_page: %s", (_, text) => {
    const startedAt = performance.now();
    const [line] = typedLinesOf(text);

    expect(line?.words).toBe(text);
    expect(performance.now() - startedAt).toBeLessThan(300);
  });

  test("keeps_line_breaks_quotes_lists_and_code_blocks", () => {
    const text = "> hello\n\n- one\n  - [ ] two\n\n```js\nconst a = one;\n```\n1. three\n";

    expect(written(text, inCapitals)).toBe(
      "> HELLO\n\n- ONE\n  - [ ] TWO\n\n```js\nconst a = one;\n```\n1. THREE\n",
    );
  });

  test("a_lost_or_doubled_mention_refuses_the_line", () => {
    expect(restoreKept("Merci", ["@alice"]).isNone()).toBe(true);
    expect(restoreKept("<x0/> et <x0/>", ["@alice"]).isNone()).toBe(true);
    expect(restoreKept("Merci <x0/>", ["@alice"]).toUndefined()).toBe("Merci @alice");
  });
});
