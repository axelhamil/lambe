import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { decodeBatch, encodeBatch } from "@lambe/translation/domain/batch/batch-format";
import type { Block } from "@lambe/translation/domain/text/block";
import type { BlockTranslation } from "@lambe/translation/domain/text/block-translation";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { parseMarkup, toMarkup } from "@lambe/translation/domain/text/markup";
import { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { BlockReader, type ReadBlock } from "./block-reader";
import type { WatcherPorts } from "./block-watcher";
import { DomPageSurface } from "./dom-page-surface";

const PROTECTED_SELECTOR = "pre, code, kbd, samp, svg";

const COMMENT_SELECTOR = ".pl-c, .hljs-comment";

type Scope = Record<string, unknown>;

const loadFixture = async (name: string): Promise<{ doc: Document; scope: Scope }> => {
  const html = await readFile(
    new URL(`../../../../../packages/translation/fixtures/${name}`, import.meta.url),
    "utf8",
  );
  const doc = new DOMParser().parseFromString(html, "text/html");
  const scope: Scope = {};

  for (const script of doc.querySelectorAll("script")) {
    new Function("window", "document", "NodeFilter", script.textContent ?? "")(
      scope,
      doc,
      NodeFilter,
    );
  }

  return { doc, scope };
};

const idSource = (): (() => BlockId) => {
  let next = 0;

  return () => {
    next += 1;

    return BlockId.create(`b${next}`).getValue();
  };
};

const silentPorts = (): WatcherPorts => ({
  mutations: () => ({ observe: () => {}, takeRecords: () => [], disconnect: () => {} }),
  intersections: () => ({ observe: () => {}, unobserve: () => {}, disconnect: () => {} }),
  nextFrame: (callback) => callback(),
  after: () => {},
  now: () => 0,
});

interface Setup {
  doc: Document;
  scope: Scope;
  surface: DomPageSurface;
  blocks: Block[];
  reads: ReadBlock[];
}

const setup = async (name: string): Promise<Setup> => {
  const { doc, scope } = await loadFixture(name);
  const reads = new BlockReader(doc, idSource()).read(doc);
  const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: silentPorts() });
  const blocks = surface.scan();

  return { doc, scope, surface, blocks, reads };
};

const bodySurface = (body: string): { doc: Document; surface: DomPageSurface; blocks: Block[] } => {
  const doc = new DOMParser().parseFromString(
    `<!doctype html><html><body>${body}</body></html>`,
    "text/html",
  );
  const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: silentPorts() });

  return { doc, surface, blocks: surface.scan() };
};

const rewrite = (nodes: InlineNode[], dropFirstText: boolean): InlineNode[] => {
  const mapped = nodes.map((node): InlineNode => {
    if (node.kind === "text") return { kind: "text", text: `T${node.text}` };

    if (node.kind === "group") return { ...node, children: rewrite(node.children, false) };

    return node;
  });
  const firstText = mapped.findIndex((node) => node.kind === "text");
  const textCount = mapped.filter((node) => node.kind === "text").length;
  const kept =
    dropFirstText && textCount > 1 ? mapped.filter((_, index) => index !== firstText) : mapped;

  return [...kept.reverse(), { kind: "text", text: " +" }];
};

const translationOf = (block: Block, index: number): BlockTranslation => ({
  blockId: block.id,
  kind: "structured",
  nodes: rewrite(block.nodes, index % 2 === 1),
});

const commitAll = (surface: DomPageSurface, blocks: Block[]): void => {
  blocks.forEach((block, index) => {
    surface.commit(translationOf(block, index));
  });
};

const elementCount = (doc: Document): number => doc.getElementsByTagName("*").length;

const allTextNodes = (doc: Document): Text[] => {
  const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_TEXT);
  const out: Text[] = [];

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Text) out.push(node);
  }

  return out;
};

const protectedHtml = (doc: Document): string[] =>
  [...doc.querySelectorAll(PROTECTED_SELECTOR)].map((el) => el.outerHTML);

const withoutCommentText = (el: Element): string => {
  const copy = el.cloneNode(true);

  if (!(copy instanceof Element)) return "";

  for (const comment of copy.querySelectorAll(COMMENT_SELECTOR)) {
    for (const text of allTextNodesUnder(comment)) text.data = "";
  }

  return copy.outerHTML;
};

const allTextNodesUnder = (root: Node): Text[] =>
  [...root.childNodes].flatMap((child) =>
    child instanceof Text ? [child] : allTextNodesUnder(child),
  );

const positionOf = (node: Node): number =>
  Array.from<Node>(node.parentNode?.childNodes ?? []).indexOf(node);

describe("DomPageSurface surroundings", () => {
  const surroundingsOf = (body: string, start: string) => {
    const { surface, blocks } = bodySurface(body);
    const found = blocks.find((block) => toMarkup(block.nodes).startsWith(start));

    if (!found) throw new Error(`No block starts with ${start}`);

    return surface.readSurroundings(found.id);
  };

  test("a_block_knows_its_section_and_the_sentence_before_it", () => {
    const body =
      "<main><h1>Sport</h1><p>Intro.</p><h2>Archery <b>basics</b></h2><p>Pick a target. Stand sideways.</p><p>Raise the bow.</p><h2>Rowing</h2><p>Hold the oar.</p></main>";

    expect(surroundingsOf(body, "Raise")).toEqual({
      section: "Archery basics",
      previous: "Stand sideways.",
    });
    expect(surroundingsOf(body, "Hold")).toEqual({ section: "Rowing", previous: "" });
  });

  test("a_heading_knows_only_its_section", () => {
    const body = "<main><h1>Request</h1><p>You can create one.</p><h2>Constructor</h2></main>";

    expect(surroundingsOf(body, "Constructor")).toEqual({ section: "Request", previous: "" });
  });

  test("the_first_block_has_no_surroundings", () => {
    expect(surroundingsOf("<main><p>Alone.</p></main>", "Alone")).toEqual({
      section: "",
      previous: "",
    });
  });
});

describe("DomPageSurface commit and restore", () => {
  test("brief_headings_stay_the_originals_after_the_headings_are_translated", async () => {
    const { surface, blocks } = await setup("github-fork-a-repo.html");
    const before = surface.readBrief().headings;

    commitAll(surface, blocks);

    expect(before[0]).toBe("Fork a repository");
    expect(surface.readBrief().headings).toEqual(before);
  });

  test("commit_translated_then_show_original_restores_outerHTML_byte_for_byte", async () => {
    const { doc, surface, blocks } = await setup("github-fork-a-repo.html");
    const before = doc.documentElement.outerHTML;

    commitAll(surface, blocks);
    const translated = doc.documentElement.outerHTML;
    surface.show("original");

    expect(blocks.length).toBeGreaterThan(20);
    expect(translated === before).toBe(false);
    expect(doc.documentElement.outerHTML === before).toBe(true);
  });

  test("commit_applies_immediately_even_after_show_original", async () => {
    const { doc, surface, blocks } = await setup("github-fork-a-repo.html");
    const block = blocks.find((candidate) => candidate.nodes.some((node) => node.kind === "text"));

    surface.show("original");
    if (block) surface.commit({ blockId: block.id, kind: "text-slots", texts: ["Bonjour"] });

    expect(block).toBeDefined();
    expect(doc.body.textContent?.includes("Bonjour")).toBe(true);
  });

  test("recommit_after_show_original_replaces_the_stored_translation", async () => {
    const { doc, surface, blocks } = await setup("react-like-page.html");
    const heading = blocks[0];
    const before = doc.documentElement.outerHTML;

    if (heading) {
      surface.commit({ blockId: heading.id, kind: "text-slots", texts: ["Premier"] });
      surface.show("original");
      surface.commit({ blockId: heading.id, kind: "text-slots", texts: ["Second"] });
      surface.show("original");
      surface.show("translated");
    }
    const h1 = doc.querySelector("h1")?.textContent;
    surface.show("original");

    expect(h1).toBe("Second");
    expect(doc.documentElement.outerHTML === before).toBe(true);
  });

  test("protected_nodes_are_byte_identical_after_translation_and_after_toggle_back", async () => {
    for (const name of ["github-fork-a-repo.html", "react-like-page.html"]) {
      const { doc, surface, blocks } = await setup(name);
      const elements = [...doc.querySelectorAll(PROTECTED_SELECTOR)];
      const before = protectedHtml(doc);
      const beforeStripped = elements.map(withoutCommentText).join("\n");

      commitAll(surface, blocks);
      const afterStripped = elements.map(withoutCommentText).join("\n");
      const changed = elements.filter((el, index) => el.outerHTML !== before[index]);
      surface.show("original");

      expect(elements.length).toBeGreaterThan(0);
      expect(afterStripped === beforeStripped).toBe(true);
      expect(changed.every((el) => el.querySelector(COMMENT_SELECTOR) !== null)).toBe(true);
      expect(protectedHtml(doc).join("\n") === before.join("\n")).toBe(true);
    }
  });

  test("highlighted_comment_text_is_translated_with_its_marker_kept", async () => {
    const { doc, surface, blocks } = await setup("react-like-page.html");
    const comments = blocks.filter((block) =>
      block.nodes.some((node) => node.kind === "text" && node.text.includes("merge the default")),
    );

    for (const block of comments) {
      surface.commit({ blockId: block.id, kind: "text-slots", texts: ["fusionner la branche"] });
    }
    const comment = [...doc.querySelectorAll("pre .pl-c")].find((el) =>
      el.textContent?.startsWith("/*"),
    );

    expect(comments.length).toBe(1);
    expect(comment?.textContent?.startsWith("/* fusionner")).toBe(true);
    expect(comment?.textContent?.endsWith("*/")).toBe(true);
  });

  test("toggle_twice_is_idempotent_and_makes_no_new_elements", async () => {
    const { doc, surface, blocks } = await setup("github-fork-a-repo.html");
    const original = doc.documentElement.outerHTML;
    const count = elementCount(doc);

    commitAll(surface, blocks);
    const translated = doc.documentElement.outerHTML;
    const counts: number[] = [elementCount(doc)];
    surface.show("original");
    surface.show("translated");
    counts.push(elementCount(doc));
    const translatedAgain = doc.documentElement.outerHTML;
    surface.show("translated");
    surface.show("original");
    surface.show("original");
    counts.push(elementCount(doc));

    expect(counts.join(",")).toBe([count, count, count].join(","));
    expect(translatedAgain === translated).toBe(true);
    expect(doc.documentElement.outerHTML === original).toBe(true);
  });

  test("original_text_nodes_keep_identity", async () => {
    const { doc, surface, blocks, reads } = await setup("github-fork-a-repo.html");
    const texts = reads.flatMap((read) => read.textNodes);
    const parents = texts.map((text) => text.parentNode);
    const walked = allTextNodes(doc);

    commitAll(surface, blocks);
    const parentsKept = texts.every((text, index) => text.parentNode === parents[index]);
    surface.show("original");
    surface.show("translated");
    surface.show("original");
    const after = allTextNodes(doc);

    expect(texts.length).toBeGreaterThan(50);
    expect(parentsKept).toBe(true);
    expect(after.length).toBe(walked.length);
    expect(after.every((text, index) => text === walked[index])).toBe(true);
  });

  test("reordered_groups_stay_under_the_same_parent", async () => {
    const { surface, blocks, reads } = await setup("github-fork-a-repo.html");
    const moved = reads.flatMap((read) => [...read.groups.values(), ...read.atoms.values()]);
    const parents = moved.map((node) => node.parentNode);
    const positions = moved.map((node) => positionOf(node));

    commitAll(surface, blocks);
    const sameParent = moved.every((node, index) => node.parentNode === parents[index]);
    const reordered = moved.filter((node, index) => positionOf(node) !== positions[index]);

    expect(moved.length).toBeGreaterThan(10);
    expect(sameParent).toBe(true);
    expect(reordered.length).toBeGreaterThan(0);
  });

  test("block_removed_from_dom_before_commit_returns_BLOCK_DETACHED_and_does_not_throw", async () => {
    const { doc, surface, blocks } = await setup("react-like-page.html");
    const heading = blocks[0];
    doc.querySelector("h1")?.remove();

    const result = heading && surface.commit(translationOf(heading, 0));

    expect(result?.isFailure).toBe(true);
    expect(result?.getError().code).toBe("BLOCK_DETACHED");
    expect(() => surface.show("translated")).not.toThrow();
  });

  test("framework_removeChild_on_original_text_node_does_not_throw", async () => {
    const { doc, scope, surface, blocks, reads } = await setup("react-like-page.html");
    const texts = reads.flatMap((read) => read.textNodes);
    const originals = texts.map((text) => text.data);
    const frame = scope.__frame;

    commitAll(surface, blocks);
    const rerender = () => {
      if (typeof frame === "object" && frame !== null && "rerender" in frame) {
        const run = frame.rerender;

        if (typeof run === "function") run.call(frame);
      }
    };

    expect(rerender).not.toThrow();
    const removed = texts.filter((text) => !text.isConnected);
    expect(() => surface.show("original")).not.toThrow();
    const detachedAfterOriginal = removed.every((text) => !text.isConnected);
    const restored = texts.map((text) => text.data).join("|");
    surface.show("translated");
    const detachedAfterTranslated = removed.every((text) => !text.isConnected);

    expect(removed.length).toBe(texts.length);
    expect(detachedAfterOriginal).toBe(true);
    expect(detachedAfterTranslated).toBe(true);
    expect(restored).toBe(originals.join("|"));
    expect(doc.querySelectorAll("kbd").length).toBe(2);
  });

  test("restore_is_exact_when_the_node_after_a_run_is_removed", () => {
    const { doc, surface, blocks } = bodySurface(
      '<div id="c">Hello <a>link</a> and <b>bold</b> world<div id="ad">Ad text</div></div>',
    );
    const run = blocks[0];

    if (run)
      surface.commit({ blockId: run.id, kind: "structured", nodes: [...run.nodes].reverse() });
    const translated = doc.getElementById("c")?.innerHTML;
    doc.getElementById("ad")?.remove();
    surface.show("original");

    expect(translated?.startsWith(" world<b>")).toBe(true);
    expect(doc.getElementById("c")?.innerHTML).toBe("Hello <a>link</a> and <b>bold</b> world");
  });

  test("restore_keeps_the_order_of_the_site_when_the_end_of_a_run_left_before_the_commit", () => {
    const { doc, surface, blocks } = bodySurface(
      '<div id="c">Hello <b>bold</b><p>One</p><p>Two</p></div>',
    );
    const run = blocks[0];
    const container = doc.getElementById("c");

    container?.querySelector("b")?.remove();
    if (run) surface.commit({ blockId: run.id, kind: "structured", nodes: run.nodes });
    container?.querySelector("p")?.after(doc.createElement("hr"));
    surface.show("original");

    expect(container?.innerHTML).toBe("Hello <p>One</p><hr><p>Two</p>");
  });

  test("dropped_group_shows_its_translated_text_once_and_comes_back_on_restore", () => {
    const { doc, surface, blocks } = bodySurface(
      '<p id="p">Read <a href="/docs">the docs</a> and <a href="/guide">the guide</a>.</p>',
    );
    const block = blocks[0];
    const paragraph = doc.getElementById("p");
    const original = paragraph?.innerHTML;
    const second = block?.nodes.find((node) => node.kind === "group" && node.key === 2);

    if (block && second?.kind === "group") {
      surface.commit({
        blockId: block.id,
        kind: "structured",
        nodes: [
          { kind: "text", text: "Lisez la doc et " },
          { ...second, children: [{ kind: "text", text: "le guide" }] },
          { kind: "text", text: "." },
        ],
      });
    }
    const translated = paragraph?.innerHTML;
    surface.show("original");
    const restored = paragraph?.innerHTML;
    surface.show("translated");

    expect(translated).toBe('Lisez la doc et <a href="/guide">le guide</a>.');
    expect(restored).toBe(original);
    expect(paragraph?.innerHTML).toBe(translated);
  });

  test.each([
    ["a_link", '<a href="#a">Evidence</a> in <a href="#b">Galilee</a> shows it.'],
    ["only_links", '<a href="#a">Evidence</a><a href="#b">Galilee</a>'],
  ])("a_block_that_starts_with_%s_dropped_then_repaired_comes_back_exact", (_, content) => {
    const { doc, surface, blocks } = bodySurface(`<p>Before.</p><p>${content}</p>`);
    const original = doc.body.innerHTML;
    const [, block] = blocks;

    if (block === undefined) throw new Error("no block");

    const stop = surface.watch({
      onBlocks: () => {},
      onProximity: () => {},
      onDetached: () => {},
    });
    const written = (nodes: InlineNode[]): BlockTranslation => ({
      blockId: block.id,
      kind: "structured",
      nodes,
    });

    surface.commit(written([{ kind: "text", text: "Les preuves le montrent." }]));
    surface.show("original");

    expect(doc.body.innerHTML).toBe(original);

    surface.show("translated");

    expect(surface.commit(written(rewrite(block.nodes, false))).isSuccess).toBe(true);

    surface.show("original");
    stop();

    expect(doc.body.innerHTML).toBe(original);
  });

  test("extra_removed_by_the_framework_is_not_reinserted", () => {
    const { doc, surface, blocks } = bodySurface('<p id="p">Hello <b>x</b></p>');
    const block = blocks[0];
    const paragraph = doc.getElementById("p");

    if (block) {
      surface.commit({
        blockId: block.id,
        kind: "structured",
        nodes: [...block.nodes, { kind: "text", text: " EXTRA" }],
      });
    }
    const translated = paragraph?.innerHTML;
    paragraph?.replaceChildren(doc.createTextNode("Framework"));
    surface.show("original");
    surface.show("translated");

    expect(translated).toBe("Hello <b>x</b> EXTRA");
    expect(paragraph?.innerHTML).toBe("Framework");
  });
});

const WIKI_COORDINATES =
  '<div id="coords"><span id="coordinates"><a href="/wiki/Geographic_coordinate_system" title="Geographic coordinate system">Coordinates</a>: <link rel="mw-deduplicated-inline-style" href="mw-data:TemplateStyles:r1156832818"><span class="plainlinks nourlexpansion"><a class="external text" href="https://geohack.toolforge.org/geohack.php?pagename=Los_Angeles&amp;params=34_03_N_118_15_W"><span class="geo-default"><span class="geo-dms" title="Maps, aerial photos, and other data for this location"><span class="latitude">34°03′N</span> <span class="longitude">118°15′W</span></span></span><span class="geo-multi-punct"><span typeof="mw:Entity">\ufeff</span> / <span typeof="mw:Entity">\ufeff</span></span><span class="geo-nondefault"><span class="geo-dec" title="Maps, aerial photos, and other data for this location">34.050°N 118.250°W</span><span style="display:none"><span typeof="mw:Entity">\ufeff</span> / <span class="geo">34.050; -118.250</span></span></span></a></span><link rel="mw:PageProp/Category" href="./Category:Pages_using_gadget_WikiMiniAtlas"></span></div>';

const WIKI_PARAGRAPH =
  '<p id="intro"><b>Los Angeles</b> (often shortened as <b>LA</b> or <b>L.A.</b>)<sup class="mw-ref reference"><a href="#cite_note-16"><span class="mw-reflink-text"><span class="cite-bracket">[</span>b<span class="cite-bracket">]</span></span></a></sup> is the <a href="/wiki/List_of_municipalities_in_California" title="List of municipalities in California">most populous city</a> in the U.S. state of <a href="/wiki/California" title="California">California</a>. With an estimated 3.87 million residents within the city limits <span>as of 2025</span><sup class="plainlinks noexcerpt noprint asof-tag update" style="display:none;"><a href="https://en.wikipedia.org/w/index.php?title=Los_Angeles&amp;action=edit" class="external text"><span>[</span>update<span>]</span></a></sup><span></span><link href="./Category:Articles_containing_potentially_dated_statements_from_2025">, it is the second-most populous city in the United States.</p>';

const MARKUP_TOKEN = /(<[^>]+>|&[a-z]+;)/;

const shout = (markup: string): string =>
  markup
    .split(MARKUP_TOKEN)
    .map((part) => (MARKUP_TOKEN.test(part) ? part : part.toUpperCase()))
    .join("");

const shouted = (el: Element | null): Element | undefined => {
  const copy = el?.cloneNode(true);

  if (!(copy instanceof Element)) return undefined;

  for (const text of allTextNodesUnder(copy)) {
    if (!text.parentElement?.closest("sup")) text.data = text.data.toUpperCase();
  }

  return copy;
};

const visibleText = (el: Element | null | undefined): string =>
  (el?.textContent ?? "").replaceAll("\ufeff", "");

const linksOf = (el: Element | null | undefined): string[] =>
  [...(el?.querySelectorAll("a") ?? [])].map(
    (link) => `${link.getAttribute("href")} ${link.textContent}`,
  );

const MARKUP_LENGTH_BEFORE = [252, 320];

describe("DomPageSurface with hidden inline text", () => {
  test("hidden_span_is_translated_in_place_and_restored_through_a_round_trip", () => {
    const { doc, surface, blocks } = bodySurface(
      '<p id="p">Before <span style="display:none">secret</span> after <link href="/x">end.</p>',
    );
    const block = blocks[0];
    const paragraph = doc.getElementById("p");
    const original = paragraph?.innerHTML;
    const markup = toMarkup(block?.nodes ?? []);
    const answer = markup
      .replace("Before", "Avant")
      .replace("secret", "caché")
      .replace("after", "après")
      .replace("end", "fin");

    if (block) {
      surface.commit({
        blockId: block.id,
        kind: "structured",
        nodes: parseMarkup(answer).unwrapOr([]),
      });
    }
    const translated = paragraph?.textContent;
    surface.show("original");

    expect(markup).toBe("Before <g1>secret</g1> after end.");
    expect(translated).toBe("Avant caché après fin.");
    expect(paragraph?.innerHTML).toBe(original);
  });
});

describe("DomPageSurface revert", () => {
  test("reverted_block_returns_to_its_original_and_can_be_translated_again", () => {
    const { doc, surface, blocks } = bodySurface("<p>Read <a href='/docs'>the docs</a> first.</p>");
    const original = doc.body.innerHTML;
    const commit = (nodes: InlineNode[]): void => {
      for (const { id } of blocks) surface.commit({ blockId: id, kind: "structured", nodes });
    };

    commit([{ kind: "text", text: "Décalé." }]);
    for (const { id } of blocks) surface.revert(id);
    surface.show("translated");
    const reverted = doc.body.innerHTML;
    commit([{ kind: "text", text: "Corrigé." }]);
    const translated = doc.body.textContent;
    surface.show("original");

    expect(reverted).toBe(original);
    expect(translated).toBe("Corrigé.");
    expect(doc.body.innerHTML).toBe(original);
  });
});

describe("DomPageSurface on Wikipedia-like markup", () => {
  const draftSurface = (body: string, reducedMotion = false) => {
    const doc = new DOMParser().parseFromString(`<body>${body}</body>`, "text/html");
    const frames: (() => void)[] = [];
    const still = Object.assign(Object.create(window), {
      matchMedia: () => ({ matches: reducedMotion }),
    });
    const surface = new DomPageSurface({
      doc,
      window: still,
      ids: idSource(),
      observers: { ...silentPorts(), nextFrame: (callback) => frames.push(callback) },
    });
    const [block] = surface.scan();

    if (block === undefined) throw new Error("The page has no block.");

    const translation = (text: string): BlockTranslation => ({
      blockId: block.id,
      kind: "structured",
      nodes: [{ kind: "text", text }],
    });
    const nextFrame = (): void => {
      for (const frame of frames.splice(0)) frame();
    };

    return {
      surface,
      translation,
      nextFrame,
      waiting: () => frames.length,
      shown: () => doc.body.textContent,
      style: () => doc.querySelector("p")?.getAttribute("style"),
      id: block.id,
    };
  };

  test("drafts_are_written_once_per_frame_and_restore_the_exact_original", () => {
    const { surface, translation, nextFrame, waiting, shown } = draftSurface("<p>Hello you</p>");

    surface.draft(translation("Bon you"));
    surface.draft(translation("Bonjour you"));
    const frames = waiting();
    const before = shown();
    nextFrame();
    const drafted = shown();
    surface.draft(translation("Bonjour vous"));
    surface.show("original");
    nextFrame();

    expect([frames, before, drafted, shown()]).toEqual([
      1,
      "Hello you",
      "Bonjour you",
      "Hello you",
    ]);
  });

  test("a_draft_holds_the_height_of_its_block_and_leaves_no_trace_of_it", () => {
    const body = '<p style="color:red;height:40px">Hello you</p>';
    const endings: ((page: ReturnType<typeof draftSurface>) => void)[] = [
      ({ surface, translation }) => surface.commit(translation("Bonjour")),
      ({ surface, id }) => surface.revert(id),
      ({ surface }) => surface.show("original"),
    ];

    for (const end of endings) {
      const page = draftSurface(body);

      page.surface.draft(page.translation("Bon you"));
      page.nextFrame();
      const during = page.style();
      end(page);

      expect(during).toContain("min-height: 40px");
      expect(page.style()).toBe("color:red;height:40px");
    }
  });

  test("a_draft_never_comes_back_over_what_replaced_it", () => {
    const { surface, translation, nextFrame, shown, id } = draftSurface("<p>Hello you</p>");

    surface.draft(translation("Bon you"));
    surface.commit(translation("Bonjour"));
    nextFrame();
    const committed = shown();
    surface.draft(translation("Bon you"));
    surface.revert(id);
    nextFrame();

    expect([committed, shown()]).toEqual(["Bonjour", "Hello you"]);
  });

  test("drafts_stay_out_of_announced_regions_and_of_pages_with_reduced_motion", () => {
    const announced = draftSurface('<div role="log"><p>Hello you</p></div>');
    const reduced = draftSurface("<p>Hello you</p>", true);

    for (const { surface, translation, nextFrame, shown } of [announced, reduced]) {
      surface.draft(translation("Bon you"));
      nextFrame();
      expect(shown()).toBe("Hello you");
    }
  });

  test("segments_are_lighter_and_the_round_trip_keeps_links_in_place", () => {
    const { doc, surface, blocks } = bodySurface(`${WIKI_COORDINATES}${WIKI_PARAGRAPH}`);
    const roots = [doc.getElementById("coords"), doc.getElementById("intro")];
    const original = doc.body.innerHTML;
    const expected = roots.map(shouted);
    const segments = blocks.map((block, index) => ({
      n: index + 1,
      markup: toMarkup(block.nodes),
    }));
    const answer = decodeBatch(
      shout(encodeBatch(segments)),
      segments.map(({ markup }) => markup),
    );

    blocks.forEach((block, index) => {
      const nodes = parseMarkup(answer.get(index + 1) ?? "").unwrapOr([]);

      surface.commit({ blockId: block.id, kind: "structured", nodes });
    });
    const translated = roots.map(visibleText);
    const translatedLinks = roots.map(linksOf);
    surface.show("original");

    const lengths = segments.map(({ markup }) => markup.length);

    expect(lengths.length).toBe(2);
    expect(lengths.every((length, index) => length < (MARKUP_LENGTH_BEFORE[index] ?? 0))).toBe(
      true,
    );
    expect(translated).toEqual(expected.map(visibleText));
    expect(translatedLinks).toEqual(expected.map(linksOf));
    expect(doc.body.innerHTML).toBe(original);
  });
});

describe("one passage of the page", () => {
  const underPointer = (doc: Document, selector: string): void => {
    Object.assign(doc, { elementFromPoint: () => doc.querySelector(selector) });
  };
  const at = { x: 0, y: 0 };

  test("the_passage_under_the_pointer_is_found_from_a_link_inside_it", () => {
    const { doc, surface, blocks } = bodySurface(
      "<p>First words.</p><p>Second <a href='/x'><b>linked words</b></a> here.</p>",
    );

    underPointer(doc, "b");

    expect(
      surface
        .passageAt(at)
        .map(({ value }) => value)
        .toUndefined(),
    ).toBe(blocks[1]?.id.value);
  });

  test("a_blank_part_of_the_page_holds_no_passage", () => {
    const { doc, surface } = bodySurface("<main><p>First words.</p><p>Second words.</p></main>");

    underPointer(doc, "main");

    expect(surface.passageAt(at).isNone()).toBe(true);
  });

  test("one_passage_switches_view_and_leaves_the_others_alone", () => {
    const { doc, surface, blocks } = bodySurface("<p>First.</p><p>Second.</p>");

    for (const { id, nodes } of blocks)
      surface.commit({ blockId: id, kind: "structured", nodes: rewrite(nodes, false) });

    const texts = (): (string | null)[] => [...doc.querySelectorAll("p")].map((p) => p.textContent);
    const [first] = blocks;

    if (first === undefined) throw new Error("The page has no passage.");

    surface.showPassage(first.id, "original");
    const original = texts();
    surface.showPassage(first.id, "translated");

    expect({ original, translated: texts() }).toEqual({
      original: ["First.", "TSecond. +"],
      translated: ["TFirst. +", "TSecond. +"],
    });
  });
});
