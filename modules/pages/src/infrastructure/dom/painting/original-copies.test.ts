import { afterEach, describe, expect, test } from "bun:test";
import { Option } from "@lambe/kernel/option";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { Block } from "@lambe/translation/domain/text/block";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { DomPageSurface } from "../surface/dom-page-surface";
import type { WatcherPorts } from "../watching/watcher-ports";
import { COPY_TAG } from "./original-copy";

const FRENCH = Option.some(LanguageCode.create("fr").getValue());

const LONG = "A long passage that a site wrote in a plain box instead of a real paragraph of text.";

const frames: (() => void)[] = [];

let clock = 0;

const ports: WatcherPorts = {
  mutations: (callback) => new MutationObserver(callback),
  intersections: () => ({ observe: () => {}, unobserve: () => {}, disconnect: () => {} }),
  nextFrame: (callback) => void frames.push(callback),
  after: (ms, callback) => {
    clock += ms;
    frames.push(callback);
  },
  now: () => clock,
};

function runFrames(): void {
  for (let frame = frames.shift(); frame; frame = frames.shift()) frame();
}

const inCapitals = (nodes: InlineNode[]): InlineNode[] =>
  nodes.map((node) => {
    if (node.kind === "text") return { kind: "text", text: node.text.toUpperCase() };

    return node.kind === "group" ? { ...node, children: inCapitals(node.children) } : node;
  });

function openPage(body: string) {
  document.documentElement.lang = "en";
  document.body.innerHTML = body;

  const before = document.documentElement.outerHTML;
  const found: Block[] = [];
  let next = 0;
  const surface = new DomPageSurface({
    doc: document,
    window,
    ids: () => {
      next += 1;

      return BlockId.create(`b${next}`).getValue();
    },
    observers: ports,
  });
  const translate = (block: Block, change = inCapitals): void => {
    surface.commit({ blockId: block.id, kind: "structured", nodes: change(block.nodes) });
    runFrames();
  };

  found.push(...surface.scan());
  stop = surface.watch({
    onBlocks: (blocks) => void found.push(...blocks),
    onProximity: () => {},
    onDetached: () => {},
  });

  return { surface, before, found, translate, html: () => document.documentElement.outerHTML };
}

let stop = (): void => {};

const copies = (): Element[] => [...document.querySelectorAll(COPY_TAG)];

const copiedTexts = (): (string | null)[] => copies().map(({ textContent }) => textContent);

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));

afterEach(() => {
  stop();
  frames.length = 0;
  document.documentElement.removeAttribute("lang");
  document.body.replaceChildren();
});

const STORY =
  '<main><h1 id="top">The bridge</h1><p>Read <a id="more" href="/more">the <b>whole</b> story</a> today.</p><ul><li>Stone</li></ul></main>';

describe("bilingual view", () => {
  test("the_original_stands_above_its_translation_with_its_links_and_both_languages_named", () => {
    const { surface, found, translate } = openPage(STORY);

    surface.pair(FRENCH);
    for (const block of found) translate(block);

    const paragraph = document.querySelector("p");
    const copy = paragraph?.firstElementChild;

    expect(copiedTexts()).toEqual(["The bridge", "Read the whole story today.", "Stone"]);
    expect(copy?.innerHTML).toBe('Read <a href="/more">the <b>whole</b> story</a> today.');
    expect(paragraph?.textContent).toEndWith("READ THE WHOLE STORY TODAY.");
    expect([copy?.getAttribute("lang"), paragraph?.lang]).toEqual(["en", "fr"]);
    expect(document.querySelectorAll("#more")).toHaveLength(1);
  });

  test("leaving_the_view_gives_the_page_back_exactly_even_when_a_link_was_lost_or_moved", () => {
    const { surface, found, before, translate, html } = openPage(STORY);
    const reversed = (nodes: InlineNode[]) => inCapitals(nodes).reverse();
    const withoutGroups = (nodes: InlineNode[]) =>
      inCapitals(nodes).filter(({ kind }) => kind !== "group");

    surface.pair(FRENCH);
    for (const block of found) translate(block, reversed);
    for (const block of found) translate(block, withoutGroups);
    const copied = copiedTexts();
    surface.show("original");

    expect(copied[1]).toBe("Read the whole story today.");
    expect(html()).toBe(before);
  });

  test("changing_the_view_reuses_the_translations_already_shown", () => {
    const { surface, found, translate, html } = openPage(STORY);

    for (const block of found) translate(block);
    const alone = html();
    surface.pair(FRENCH);
    runFrames();
    const paired = copies().length;
    surface.pair(Option.none());
    runFrames();

    expect({ paired, back: html() === alone }).toEqual({ paired: 3, back: true });
  });

  test("only_running_text_is_doubled", () => {
    const { surface, found, translate } = openPage(
      `<nav><ul><li>Home page</li></ul></nav><main><p>Kept text</p><div>Short label</div><div>${LONG}</div><p style="display:flex">In a row</p><table><tr><td>Cell</td></tr></table><button>Send it</button></main>`,
    );

    surface.pair(FRENCH);
    for (const block of found) translate(block);

    expect(copiedTexts()).toEqual(["Kept text", LONG]);
  });

  test("a_copy_is_never_read_as_text_of_the_page_and_leaves_with_a_text_the_site_rewrites", async () => {
    const { surface, found, translate } = openPage("<main><p>First words</p></main>");
    const paragraph = document.querySelector("p");

    surface.pair(FRENCH);
    for (const block of found) translate(block);
    document.body.append(paragraph ?? "");
    await settled();
    runFrames();
    const known = found.length;
    const moved = copiedTexts();
    if (paragraph?.lastChild) paragraph.lastChild.nodeValue = "Other words";
    await settled();
    runFrames();

    expect({ known, moved }).toEqual({ known: 1, moved: ["First words"] });
    expect(paragraph?.outerHTML).toBe("<p>Other words</p>");
    expect(found.at(-1)?.nodes).toEqual([{ kind: "text", text: "Other words" }]);
  });

  test("text_added_later_under_a_translated_box_is_not_taken_for_the_target_language", async () => {
    const { surface, found, translate } = openPage("<main><ul><li>First words</li></ul></main>");

    surface.pair(FRENCH);
    for (const block of found) translate(block);
    document.querySelector("li")?.insertAdjacentHTML("beforeend", "<p>Added words</p>");
    await settled();
    runFrames();

    expect(found.at(-1)?.nodes).toEqual([{ kind: "text", text: "Added words" }]);
    expect(found.at(-1)?.language.isNone()).toBe(true);
  });

  test("one_passage_put_back_loses_only_its_own_copy", () => {
    const { surface, found, translate } = openPage("<main><p>First</p><p>Second</p></main>");
    const [first] = found;

    surface.pair(FRENCH);
    for (const block of found) translate(block);
    if (first) surface.showPassage(first.id, "original");
    const left = copiedTexts();
    if (first) surface.showPassage(first.id, "translated");
    runFrames();

    expect([left, copiedTexts()]).toEqual([["Second"], ["First", "Second"]]);
  });
});
