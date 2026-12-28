import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import type { BlockRole } from "@lambe/translation/domain/text/block";
import { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { BlockReader } from "../reading/block-reader";
import { PageRoles } from "./page-roles";

const EXPECTED_ROLE: Record<string, BlockRole> = {
  first: "main",
  side: "side",
  last: "menu",
  never: "never",
};

const PAGES = [
  ["github-repo", "https://github.com/acme/widget"],
  ["github-issue", "https://github.com/acme/widget/issues/128"],
  ["github-issues", "https://github.com/acme/widget/issues"],
  ["github-pull", "https://github.com/acme/widget/pull/131"],
  ["github-releases", "https://github.com/acme/widget/releases"],
  ["github-wiki", "https://github.com/acme/widget/wiki"],
  ["wikipedia-article", "https://en.wikipedia.org/wiki/Canal_lock"],
  ["stack-overflow-question", "https://stackoverflow.com/questions/1/why"],
  ["reddit-post", "https://www.reddit.com/r/programming/comments/1/tool/"],
  ["hacker-news-item", "https://news.ycombinator.com/item?id=1"],
  ["mdn-reference", "https://developer.mozilla.org/en-US/docs/Web/API/Board/draw"],
  ["npm-package", "https://www.npmjs.com/package/widget"],
] as const;

interface PlacedText {
  text: string;
  expected: string | undefined;
  role: BlockRole;
}

const load = async (name: string): Promise<Document> => {
  const file = new URL(
    `../../../../../../packages/translation/fixtures/sites/${name}.html`,
    import.meta.url,
  );

  return new DOMParser().parseFromString(await readFile(file, "utf8"), "text/html");
};

function placedTexts(doc: Document, url: string): PlacedText[] {
  let next = 0;
  const ids = (): BlockId => {
    next += 1;

    return BlockId.create(`b${next}`).getValue();
  };

  return new BlockReader(doc, ids, new PageRoles(doc, () => url)).read(doc).map((read) => {
    const filled = read.textNodes.find((text) => text.data.trim() !== "");
    const mark = filled?.parentElement?.closest("[data-expect]")?.getAttribute("data-expect");

    return {
      text: read.textNodes.map((text) => text.data).join(""),
      expected: EXPECTED_ROLE[mark ?? ""],
      role: read.block.role,
    };
  });
}

const misplaced = (texts: PlacedText[]): PlacedText[] =>
  texts.filter(({ expected, role }) => expected !== role);

describe("site text rules", () => {
  test.each(PAGES)("%s_reads_its_main_text_first_and_leaves_its_menus", async (name, url) => {
    const texts = placedTexts(await load(name), url);

    expect(misplaced(texts)).toEqual([]);
    expect(texts.some(({ role }) => role === "main")).toBe(true);
  });

  test.each(PAGES)("%s_is_still_translated_when_its_rule_finds_nothing", async (name, url) => {
    const doc = await load(name);
    const main = [...doc.querySelectorAll('[data-expect="first"]')];

    for (const el of doc.querySelectorAll("body *")) {
      for (const { name: attribute } of [...el.attributes])
        if (attribute !== "data-expect") el.removeAttribute(attribute);
    }

    const texts = placedTexts(doc, url);
    const lost = texts.filter(({ expected, role }) => expected === "main" && role === "never");

    expect(main.length).toBeGreaterThan(0);
    expect(lost).toEqual([]);
    expect(texts.some(({ role }) => role === "main")).toBe(true);
  });

  test("the_labels_sponsor_button_and_commit_count_of_github_are_never_text_to_translate", async () => {
    const pages = [
      placedTexts(await load("github-repo"), "https://github.com/acme/widget"),
      placedTexts(await load("github-issues"), "https://github.com/acme/widget/issues"),
      placedTexts(await load("github-issue"), "https://github.com/acme/widget/issues/128"),
    ];
    const fixed = pages
      .flat()
      .filter(({ text }) => /^(?:Sponsor|1,204 Commits|needs triage|bug|Task)/.test(text.trim()));

    expect(fixed.length).toBeGreaterThanOrEqual(5);
    expect(fixed.filter(({ role }) => role !== "never")).toEqual([]);
  });

  test.each(["https://github.com.example/acme/widget", "https://docs.github.com/en/get-started"])(
    "a_rule_stays_on_its_own_site: %s",
    async (url) => {
      const texts = placedTexts(await load("github-repo"), url);

      expect(texts.some(({ role }) => role === "never")).toBe(false);
    },
  );
});
