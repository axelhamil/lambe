import { afterEach, describe, expect, mock, test } from "bun:test";
import type { Block } from "../../domain/block/block";
import { textSlots } from "../../domain/block/block-translation";
import { BlockId } from "../../domain/block/value-objects/block-id.vo";
import type { ProximityEntry, WatcherPorts } from "./block-watcher";
import { DomPageSurface } from "./dom-page-surface";

const htmlOf = (root: ParentNode): string =>
  [...root.childNodes]
    .map((node) => (node instanceof Element ? shadowHtmlOf(node) : `${node.nodeValue}`))
    .join("");

const shadowHtmlOf = (el: Element): string => {
  const shadow = el.shadowRoot ? `{${htmlOf(el.shadowRoot)}}` : "";

  return `<${el.localName}>${shadow}${htmlOf(el)}</${el.localName}>`;
};

function attachTemplates(root: ParentNode): void {
  for (const template of root.querySelectorAll("template[data-mode]")) {
    const host = template.parentElement;

    if (!host || !(template instanceof HTMLTemplateElement)) continue;

    const mode = template.dataset.mode === "closed" ? "closed" : "open";
    const shadow = host.attachShadow({ mode });

    template.remove();
    shadow.innerHTML = template.innerHTML;
    attachTemplates(shadow);
  }
}

const textOf = (block: Block): string =>
  textSlots(block.nodes).join("").replace(/\s+/g, " ").trim();

const frames = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30));

function open(body: string) {
  document.body.innerHTML = body;
  attachTemplates(document.body);

  let clock = 0;
  const targets = new Set<Element>();
  const frame = mock((callback: () => void) => {
    setTimeout(callback, 0);
  });
  const ports: WatcherPorts = {
    mutations: (callback) => {
      const observer = new MutationObserver(callback);

      return {
        observe: (node, options) => observer.observe(node, options),
        takeRecords: () => observer.takeRecords(),
        disconnect: () => observer.disconnect(),
      };
    },
    intersections: (_callback: (entries: ProximityEntry[]) => void) => ({
      observe: (target) => targets.add(target),
      unobserve: (target) => targets.delete(target),
      disconnect: () => targets.clear(),
    }),
    nextFrame: frame,
    after: (ms, callback) => {
      setTimeout(() => {
        clock += ms;
        callback();
      }, 0);
    },
    now: () => clock,
  };
  let next = 0;
  const ids = (): BlockId => BlockId.create(`b${++next}`).getValue();
  const surface = new DomPageSurface({ doc: document, window, ids, observers: ports });
  const blocks = surface.scan();
  const late: Block[] = [];
  const gone: string[] = [];

  stopWatching = surface.watch({
    onBlocks: (found) => late.push(...found),
    onProximity: () => {},
    onDetached: (lost) => gone.push(...lost.map(({ value }) => value)),
  });

  return { surface, blocks, late, gone, targets, frame };
}

let stopWatching = (): void => {};

const translateAll = (surface: DomPageSurface, blocks: Block[]): void => {
  for (const { id, nodes } of blocks) {
    const texts = textSlots(nodes).map((text) => text.toUpperCase());

    surface.commit({ blockId: id, kind: "text-slots", texts });
  }
};

const shadowOf = (selector: string): ShadowRoot => {
  const root = document.querySelector(selector)?.shadowRoot;

  if (!root) throw new Error(`${selector} has no open shadow root`);

  return root;
};

afterEach(() => {
  stopWatching();
  document.body.innerHTML = "";
});

describe("text in a shadow DOM", () => {
  const read: [string, string, string[]][] = [
    [
      "open_roots_are_read_in_the_order_of_the_page",
      `<p>Before</p><x-note><template data-mode="open"><p>Inside</p><x-deep><template data-mode="open">Deeper</template></x-deep></template></x-note><p>After</p>`,
      ["Before", "Inside", "Deeper", "After"],
    ],
    [
      "closed_roots_are_left_alone",
      `<p>Before</p><x-note><template data-mode="closed"><p>Secret</p></template></x-note><p>After</p>`,
      ["Before", "After"],
    ],
    [
      "slotted_text_is_read_once_where_it_shows",
      `<x-card><span slot="end">Last words</span><b slot="title">Title</b><p>Body text</p><template data-mode="open"><h2><slot name="title"></slot></h2><p>Fixed</p><slot></slot><footer><slot name="end">Unused fallback</slot></footer></template></x-card>`,
      ["Title", "Fixed", "Body text", "Last words"],
    ],
    [
      "text_forwarded_through_two_slots_is_read_once",
      `<x-outer>Hello there<template data-mode="open"><x-inner><slot></slot><template data-mode="open"><p>Label</p><div><slot></slot></div></template></x-inner></template></x-outer>`,
      ["Label", "Hello there"],
    ],
    [
      "fallback_of_an_empty_slot_is_read",
      `<x-card><template data-mode="open"><p>Say <slot>nothing yet</slot></p></template></x-card>`,
      ["Say nothing yet"],
    ],
    [
      "a_word_in_a_component_stays_in_its_sentence",
      `<p>Read the <x-link>manual<!-- lit --><template data-mode="open"><a><slot></slot></a><i>opens a tab</i></template></x-link> first.</p>`,
      ["Read the manual first.", "opens a tab"],
    ],
    [
      "exclusions_of_the_host_and_of_the_slot_apply",
      `<div translate="no"><x-a><template data-mode="open"><p>Brand</p></template></x-a></div><x-b>let a = b<template data-mode="open"><pre><slot></slot></pre></template></x-b><p>Type <x-c>run it<template data-mode="open"><code><slot></slot></code></template></x-c> now</p>`,
      ["Type now"],
    ],
    [
      "our_own_elements_are_never_read",
      `<p>Page</p><lambe-dot><template data-mode="open"><button>Translate</button></template></lambe-dot>`,
      ["Page"],
    ],
  ];

  test.each(read)("%s", (_name, body, expected) => {
    expect(open(body).blocks.map(textOf)).toEqual(expected);
  });

  test("the_original_comes_back_exactly", () => {
    const { surface, blocks, frame } = open(
      `<x-card><b slot="title">Title</b>Loose <i>words</i> here<template data-mode="open"> Direct text <h2><slot name="title"></slot></h2><div>Around <slot></slot></div></template></x-card>`,
    );
    const before = htmlOf(document.body);

    for (const { id, nodes } of blocks)
      surface.commit({
        blockId: id,
        kind: "structured",
        nodes: [...nodes].reverse().concat([{ kind: "text", text: " fin" }]),
      });

    const translated = htmlOf(document.body);
    surface.show("original");

    expect(translated.match(/ fin/g)?.length).toBe(blocks.length);
    expect(htmlOf(document.body)).toBe(before);
    expect(frame).not.toHaveBeenCalled();
  });

  test("the_role_comes_from_around_the_host_and_the_slot", () => {
    const { blocks } = open(
      `<main><p>Story of the river</p><x-a><template data-mode="open"><p>Note</p></template></x-a><x-b>Home<template data-mode="open"><nav><slot></slot></nav></template></x-b></main><footer><x-c><template data-mode="open"><p>Legal</p></template></x-c></footer>`,
    );

    expect(blocks.map((block) => [textOf(block), block.role])).toEqual([
      ["Story of the river", "main"],
      ["Note", "main"],
      ["Home", "menu"],
      ["Legal", "menu"],
    ]);
  });

  test("slotted_text_is_watched_where_it_shows", () => {
    const { targets } = open(
      `<x-app style="display: contents">Slotted words<template data-mode="open"><div id="pane"><slot style="display: contents"></slot></div></template></x-app>`,
    );

    expect([...targets].map(({ id }) => id)).toEqual(["pane"]);
  });
});

describe("shadow DOM that changes", () => {
  test("text_rewritten_and_added_inside_an_open_root_is_read_again", async () => {
    const { surface, blocks, late, gone } = open(
      `<x-a><template data-mode="open"><p id="one">First</p></template></x-a>`,
    );
    translateAll(surface, blocks);

    const root = shadowOf("x-a");
    const [text] = root.querySelector("#one")?.childNodes ?? [];

    if (text) text.nodeValue = "Second";

    root.append(document.createElement("section"));
    root.querySelector("section")?.append("Third");
    await frames();

    expect(gone).toEqual(["b1"]);
    expect(late.map(textOf).sort()).toEqual(["Second", "Third"]);
  });

  test("a_component_added_later_is_read_then_followed", async () => {
    const { late } = open(`<p>Page</p><div id="feed"></div>`);
    const added = document.createElement("x-late");
    added.attachShadow({ mode: "open" }).innerHTML = "<p>Fresh</p>";

    document.querySelector("#feed")?.append(added);
    await frames();
    added.shadowRoot?.querySelector("p")?.after("and more");
    await frames();

    expect(late.map(textOf)).toEqual(["Fresh", "and more"]);
  });

  test("text_dropped_into_a_slot_later_is_read", async () => {
    const { late } = open(
      `<x-a><template data-mode="open"><p>Label <slot></slot></p><h2><slot name="title"></slot></h2></template></x-a>`,
    );
    const title = document.createElement("span");
    title.slot = "title";
    title.textContent = "Title";

    document.querySelector("x-a")?.append("Loose", title);
    await frames();

    expect(late.map(textOf).sort()).toEqual(["Loose", "Title"]);
  });

  test("a_removed_piece_of_slotted_text_leaves_the_rest_translated_again", async () => {
    const { late, gone } = open(
      `<x-a>Keep <b>drop</b><template data-mode="open"><p><slot></slot></p></template></x-a>`,
    );

    document.querySelector("x-a b")?.remove();
    await frames();

    expect(gone).toEqual(["b1"]);
    expect(late.map(textOf)).toEqual(["Keep"]);
  });

  test("a_sentence_that_grows_around_a_component_is_read_again_whole", async () => {
    const { late, gone } = open(
      `<p>Read the <x-link>manual<template data-mode="open"><a><slot></slot></a></template></x-link></p>`,
    );

    document.querySelector("p")?.append(" before you start.");
    await frames();

    expect(gone).toEqual(["b1"]);
    expect(late.map(textOf)).toEqual(["Read the manual before you start."]);
  });

  test("a_removed_component_gives_its_blocks_back", async () => {
    const { gone, targets } = open(
      `<x-a><template data-mode="open"><p>Inside</p></template></x-a>`,
    );

    document.querySelector("x-a")?.remove();
    await frames();

    expect(gone).toEqual(["b1"]);
    expect(targets.size).toBe(0);
  });
});

describe("what stays out of a translation across shadow roots", () => {
  test("a_date_the_site_draws_in_its_own_root_is_never_read", () => {
    const { blocks } = open(
      '<p>opened <relative-time><template data-mode="open">on Aug 15, 2012</template>Aug 15</relative-time></p><div><relative-time style="display: block"><template data-mode="open">last year</template></relative-time></div><p>The view fails.</p>',
    );

    expect(blocks.map(textOf)).toEqual(["The view fails."]);
  });

  test("text_added_in_a_root_under_a_field_mirror_is_left_alone", async () => {
    const { late } = open(
      '<form><div id="mirror" aria-hidden="true">is open crash<x-tag><template data-mode="open"><p>tag</p></template></x-tag></div><input value="is open crash"></form>',
    );

    const label = document.createElement("p");

    label.textContent = "label";
    shadowOf("x-tag").append(label);
    await frames();

    expect(late).toEqual([]);
  });
});
