import { afterEach, describe, expect, mock, test } from "bun:test";
import { readFile } from "node:fs/promises";
import type { Option } from "@lambe/kernel/option";
import type { ProximityRank } from "@lambe/translation/domain/dispatch/translation-queue";
import type { Block } from "@lambe/translation/domain/text/block";
import { textSlots } from "@lambe/translation/domain/text/block-translation";
import { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { DomPageSurface } from "../surface/dom-page-surface";
import {
  browserWatcherPorts,
  type IntersectionPort,
  type ProximityEntry,
  type WatcherPorts,
} from "./watcher-ports";

type Scope = Record<string, unknown>;

const loadFixture = async (name: string): Promise<{ doc: Document; scope: Scope }> => {
  const html = await readFile(
    new URL(`../../../../../../packages/translation/fixtures/${name}`, import.meta.url),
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

class FakeIntersections implements IntersectionPort {
  public readonly observed = new Set<Element>();
  public readonly pending: Element[] = [];

  public constructor(public readonly emit: (entries: ProximityEntry[]) => void) {}

  public observe(target: Element): void {
    if (this.observed.has(target)) return;

    this.observed.add(target);
    this.pending.push(target);
  }

  public deliverInitial(layout: (target: Element) => ProximityEntry): void {
    this.emit(this.pending.splice(0).map(layout));
  }

  public unobserve(target: Element): void {
    this.observed.delete(target);
  }

  public disconnect(): void {
    this.observed.clear();
  }
}

interface Harness {
  ports: WatcherPorts;
  frames: ReturnType<typeof mock<(callback: () => void) => void>>;
  near: () => FakeIntersections | undefined;
  viewport: () => FakeIntersections | undefined;
  advance: (ms: number) => void;
}

const NEAR_MARGIN = "100% 0px 100% 0px";
const VIEWPORT_MARGIN = "0px";

const harness = (realMutations: boolean, msPerRead = 0): Harness => {
  const observers = new Map<string, FakeIntersections>();
  const clock = { now: 0 };
  const alarms = new Map<() => void, number>();
  const frames = mock((callback: () => void) => {
    setTimeout(callback, 0);
  });

  return {
    frames,
    near: () => observers.get(NEAR_MARGIN),
    viewport: () => observers.get(VIEWPORT_MARGIN),
    advance: (ms) => {
      clock.now += ms;

      for (const [ring, at] of [...alarms]) {
        if (at > clock.now) continue;

        alarms.delete(ring);
        ring();
      }
    },
    ports: {
      mutations: (callback) =>
        realMutations
          ? new MutationObserver(callback)
          : { observe: () => {}, takeRecords: () => [], disconnect: () => {} },
      intersections: (callback, lookAhead) => {
        const observer = new FakeIntersections(callback);
        observers.set(lookAhead, observer);

        return observer;
      },
      nextFrame: frames,
      after: (ms, callback) => {
        alarms.set(callback, clock.now + ms);
      },
      now: () => {
        clock.now += msPerRead;

        return clock.now;
      },
    },
  };
};

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20));

const listener = () => ({
  onBlocks: mock((_blocks: Block[]) => {}),
  onProximity: mock((_id: BlockId, _rank: Option<ProximityRank>) => {}),
  onDetached: mock((_ids: BlockId[]) => {}),
});

const rankLabel = (rank: Option<ProximityRank>): string =>
  rank.isSome() ? `${rank.unwrap()}` : "none";

const callFunction = (scope: Scope, name: string, ...args: unknown[]): void => {
  const fn = scope[name];

  if (typeof fn === "function") fn(...args);
};

const textOf = (block: Block): string => textSlots(block.nodes).join("").trim();

const entry = (target: Element, isIntersecting: boolean): ProximityEntry => ({
  target,
  isIntersecting,
});

describe("BlockWatcher through DomPageSurface.watch", () => {
  test("watcher_reports_blocks_added_after_start", async () => {
    const { doc, scope } = await loadFixture("spa-feed.html");
    const { ports } = harness(true);
    const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: ports });
    const events = listener();
    const initial = surface.scan();
    const stop = surface.watch(events);

    callFunction(scope, "__append", 3);
    await settle();
    const reported = events.onBlocks.mock.calls.flatMap(([blocks]) => blocks);
    callFunction(scope, "__trim");
    await settle();
    const dropped = events.onDetached.mock.calls.flatMap(([ids]) => ids.map((id) => id.value));
    stop();

    expect(initial.map(({ role }) => role)).toEqual(["menu"]);
    expect(events.onBlocks.mock.calls.length).toBe(1);
    expect(reported.map(textOf).join("|")).toBe(
      [1, 2, 3].flatMap((n) => [`Release ${n}`, "Run  to upgrade to this release."]).join("|"),
    );
    expect(dropped.join(",")).toBe(
      reported
        .slice(0, 2)
        .map((block) => block.id.value)
        .join(","),
    );
  });

  test("surface_own_mutations_do_not_retrigger_scanning", async () => {
    const { doc } = await loadFixture("github-fork-a-repo.html");
    const { ports, frames } = harness(true);
    const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: ports });
    const events = listener();
    const blocks = surface.scan().slice(0, 10);
    const stop = surface.watch(events);

    for (const block of blocks) {
      surface.commit({
        blockId: block.id,
        kind: "structured",
        nodes: [...block.nodes].reverse().concat([{ kind: "text", text: " extra" }]),
      });
    }
    surface.show("original");
    surface.show("translated");
    await settle();
    stop();

    expect(blocks.length).toBe(10);
    expect(events.onBlocks.mock.calls.length).toBe(0);
    expect(frames.mock.calls.length).toBe(0);
  });

  test("proximity_rank_zero_for_visible_one_for_margin_none_when_far", async () => {
    const doc = new DOMParser().parseFromString(
      "<!doctype html><html><body><p>Visible text</p><p>Next screen</p><p>Far below</p>Loose text</body></html>",
      "text/html",
    );
    const { ports, near, viewport } = harness(false);
    const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: ports });
    const events = listener();
    const blocks = surface.scan();
    surface.watch(events);
    const [visible, margin, far] = [...doc.querySelectorAll("p")];

    if (visible && margin && far) {
      near()?.emit([
        entry(visible, true),
        entry(margin, true),
        entry(far, false),
        entry(doc.body, false),
      ]);
      await Promise.resolve();
      viewport()?.emit([
        entry(visible, true),
        entry(margin, false),
        entry(far, false),
        entry(doc.body, false),
      ]);
    }
    await settle();
    const reports = events.onProximity.mock.calls.map(
      ([id, rank]) => `${id.value}:${rankLabel(rank)}`,
    );

    expect(blocks.length).toBe(4);
    expect(near()?.observed.size).toBe(4);
    expect(viewport()?.observed.size).toBe(4);
    expect(reports.join(",")).toBe("b1:0,b2:1,b3:none,b4:none");
  });

  test("unsubscribe_disconnects_both_observers", async () => {
    const { doc, scope } = await loadFixture("spa-feed.html");
    const { ports, near, viewport } = harness(true);
    const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: ports });
    const events = listener();
    surface.scan();
    const stop = surface.watch(events);

    callFunction(scope, "__append", 1);
    await settle();
    const observedBefore = [near()?.observed.size, viewport()?.observed.size];
    stop();
    callFunction(scope, "__append", 1);
    await settle();

    expect(observedBefore).toEqual([3, 3]);
    expect(near()?.observed.size).toBe(0);
    expect(viewport()?.observed.size).toBe(0);
    expect(events.onBlocks.mock.calls.length).toBe(1);
  });

  test("block_added_later_on_an_already_observed_target_gets_the_cached_rank", async () => {
    const doc = new DOMParser().parseFromString(
      "<!doctype html><html><body>Loose one<p>Para text</p></body></html>",
      "text/html",
    );
    const { ports, near, viewport } = harness(true);
    const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: ports });
    const events = listener();
    surface.scan();
    const stop = surface.watch(events);
    near()?.deliverInitial((target) => entry(target, true));
    viewport()?.deliverInitial((target) => entry(target, true));

    doc.body.append("Loose two");
    await settle();
    const added = events.onBlocks.mock.calls.flatMap(([blocks]) => blocks);
    const reports = events.onProximity.mock.calls.map(
      ([id, rank]) => `${id.value}:${rankLabel(rank)}`,
    );
    stop();

    expect(added.map(textOf).join("|")).toBe("Loose two");
    expect(near()?.pending.length).toBe(0);
    expect(viewport()?.pending.length).toBe(0);
    expect(reports.join(",")).toBe("b1:0,b2:0,b3:0");
  });

  test("jump_from_far_to_visible_reports_rank_zero_without_passing_through_near", async () => {
    const doc = new DOMParser().parseFromString(
      "<!doctype html><html><body><p>Anchor target</p></body></html>",
      "text/html",
    );
    const { ports, near, viewport } = harness(false);
    const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: ports });
    const events = listener();
    surface.scan();
    surface.watch(events);
    const paragraph = doc.querySelector("p");

    if (paragraph) {
      near()?.emit([entry(paragraph, false)]);
      viewport()?.emit([entry(paragraph, false)]);
      await settle();
      near()?.emit([entry(paragraph, true)]);
      viewport()?.emit([entry(paragraph, true)]);
    }
    await settle();
    const reports = events.onProximity.mock.calls.map(([, rank]) => rankLabel(rank));

    expect(reports.join(",")).toBe("none,0");
  });

  test("rank_follows_scrolling_into_and_out_of_the_viewport", async () => {
    const doc = new DOMParser().parseFromString(
      "<!doctype html><html><body><p>On screen</p><p>Below the fold</p></body></html>",
      "text/html",
    );
    const { ports, near, viewport } = harness(false);
    const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: ports });
    const events = listener();
    surface.scan();
    surface.watch(events);
    const [onScreen, below] = [...doc.querySelectorAll("p")];

    if (onScreen && below) {
      near()?.emit([entry(onScreen, true), entry(below, true)]);
      viewport()?.emit([entry(onScreen, true), entry(below, false)]);
      await settle();
      events.onProximity.mockClear();
      viewport()?.emit([entry(onScreen, false), entry(below, true)]);
    }
    await settle();
    const reports = events.onProximity.mock.calls.map(
      ([id, rank]) => `${id.value}:${rankLabel(rank)}`,
    );

    expect(reports.join(",")).toBe("b1:1,b2:0");
  });

  test("detached_blocks_are_forgotten_by_the_surface", async () => {
    const { doc, scope } = await loadFixture("spa-feed.html");
    const { ports, near } = harness(true);
    const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: ports });
    const events = listener();
    surface.scan();
    const stop = surface.watch(events);

    callFunction(scope, "__append", 1);
    await settle();
    const [heading] = events.onBlocks.mock.calls.flatMap(([blocks]) => blocks);
    const article = doc.querySelector("article");
    callFunction(scope, "__trim");
    await settle();
    const observedAfterTrim = [...(near()?.observed ?? [])];
    if (article) doc.querySelector("main")?.append(article);
    await settle();
    const result =
      heading && surface.commit({ blockId: heading.id, kind: "text-slots", texts: ["Version"] });
    stop();

    expect(observedAfterTrim).toEqual([doc.documentElement]);
    expect(result?.isFailure).toBe(true);
    expect(doc.querySelector("h2")?.textContent).toBe("Release 1");
  });

  test("detached_then_reattached_block_shows_its_original_text", async () => {
    const doc = new DOMParser().parseFromString(
      '<!doctype html><html><body><main><section id="s"><p>Hello world</p></section></main></body></html>',
      "text/html",
    );
    const { ports } = harness(true);
    const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: ports });
    const [block] = surface.scan();
    const stop = surface.watch(listener());
    const section = doc.getElementById("s");

    if (block) surface.commit({ blockId: block.id, kind: "text-slots", texts: ["Bonjour monde"] });
    section?.remove();
    await settle();
    if (section) doc.querySelector("main")?.append(section);
    await settle();
    surface.show("original");
    stop();

    expect(doc.querySelector("p")?.textContent).toBe("Hello world");
  });

  test("replaced_head_text_restores_the_rest_of_the_run", async () => {
    const doc = new DOMParser().parseFromString(
      '<!doctype html><html><body><div id="c">Hello <a>link</a> world</div></body></html>',
      "text/html",
    );
    const { ports } = harness(true);
    const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: ports });
    const [block] = surface.scan();
    const stop = surface.watch(listener());
    const container = doc.getElementById("c");

    if (block) {
      surface.commit({
        blockId: block.id,
        kind: "text-slots",
        texts: ["Bonjour ", "lien", " monde"],
      });
    }
    const head = container?.firstChild;
    if (head) container?.replaceChild(doc.createTextNode("Hi "), head);
    await settle();
    surface.show("original");
    stop();

    expect(container?.innerHTML).toBe("Hi <a>link</a> world");
  });
});

describe("look ahead of the browser observers", () => {
  const native = globalThis.IntersectionObserver;

  afterEach(() => {
    globalThis.IntersectionObserver = native;
  });

  const marginsGiven = (panelSupport: object): unknown[] => {
    const given: unknown[] = [];

    class Observer extends native {
      public constructor(callback: IntersectionObserverCallback, init?: IntersectionObserverInit) {
        super(callback, init);
        given.push(init);
      }
    }

    Object.assign(Observer.prototype, panelSupport);
    globalThis.IntersectionObserver = Observer;
    browserWatcherPorts(window).intersections(() => {}, NEAR_MARGIN);

    return given;
  };

  test("covers_panels_without_stacking_on_the_page_margin", () => {
    expect(marginsGiven({ scrollMargin: "" })).toEqual([{ scrollMargin: NEAR_MARGIN }]);
  });

  test("keeps_the_page_margin_where_panels_are_not_supported", () => {
    expect(marginsGiven({})).toEqual([{ rootMargin: NEAR_MARGIN }]);
  });
});

describe("BlockWatcher on blocks whose first node has no box", () => {
  test.each([
    ["a stylesheet link", '<p id="seen"><link rel="stylesheet">Main article</p>'],
    ["a style", '<p><style>a{}</style><a id="seen">Main article</a></p>'],
    ["a hidden icon", '<p><i class="off">x</i> <a id="seen">Main article</a></p>'],
    ["display contents", '<p><span class="flat"><a id="seen">Main article</a></span></p>'],
    ["text in display contents", '<p id="seen"><span class="flat">Main article</span></p>'],
    ["a parent in display contents", '<div id="seen"><p class="flat">Main article</p></div>'],
    ["several hidden texts", '<p id="seen"><a class="off">Main</a> <a class="off">article</a></p>'],
    ["only hidden text", '<p><link rel="stylesheet"><b class="off" id="seen">Main article</b></p>'],
  ])("%s_is_watched_through_the_node_that_shows_the_text", (_case, body) => {
    const doc = new DOMParser().parseFromString(
      `<!doctype html><html><head><style>.off{display:none}.flat{display:contents}</style></head><body>${body}</body></html>`,
      "text/html",
    );
    const { ports, near, viewport } = harness(false);
    const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: ports });
    surface.scan();
    const stop = surface.watch(listener());
    const watched = [near(), viewport()].map((observer) =>
      [...(observer?.observed ?? [])].map((target) => target.id),
    );
    stop();

    expect(watched).toEqual([["seen"], ["seen"]]);
  });
});

describe("BlockWatcher on content revealed later", () => {
  const watchedPage = (body: string) => {
    const doc = new DOMParser().parseFromString(
      `<!doctype html><html><head><style>.collapsed{display:none}</style></head><body>${body}</body></html>`,
      "text/html",
    );
    const { ports, near, viewport } = harness(true);
    const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: ports });
    const events = listener();
    const initial = surface.scan().map(textOf);
    const stop = surface.watch(events);
    const reported = (): string[] =>
      events.onBlocks.mock.calls.flatMap(([blocks]) => blocks).map(textOf);
    const ranks = (): string[] =>
      events.onProximity.mock.calls.map(([id, rank]) => `${id.value}:${rankLabel(rank)}`);

    return { doc, initial, stop, reported, ranks, near, viewport };
  };

  test("hidden_section_is_read_at_scan_and_ranked_once_it_becomes_visible", async () => {
    const { doc, initial, stop, reported, ranks, near, viewport } = watchedPage(
      '<main><p>Lead paragraph</p><section id="more" class="collapsed"><p>Early life</p></section></main>',
    );
    const hidden = doc.querySelector("#more p");

    near()?.deliverInitial((target) => entry(target, target !== hidden));
    viewport()?.deliverInitial((target) => entry(target, target !== hidden));
    await settle();
    doc.getElementById("more")?.classList.remove("collapsed");
    if (hidden) {
      near()?.emit([entry(hidden, true)]);
      viewport()?.emit([entry(hidden, true)]);
    }
    await settle();
    stop();

    expect(initial).toEqual(["Lead paragraph", "Early life"]);
    expect(reported()).toEqual([]);
    expect(ranks()).toEqual(["b1:0", "b2:none", "b2:0"]);
  });

  test("attribute_changes_on_links_and_footnotes_create_no_block", async () => {
    const { doc, initial, stop, reported } = watchedPage(
      '<main><p>See <a href="https://example.com/docs">https://example.com/docs</a> for details.</p><p>Notes<sup class="reference">[note a]</sup> here.</p></main>',
    );

    doc.querySelector("a")?.setAttribute("href", "https://example.com/other");
    doc.querySelector("a")?.setAttribute("class", "visited");
    doc.querySelector("sup")?.setAttribute("class", "reference highlighted");
    await settle();
    stop();

    expect(initial).toEqual(["See  for details.", "Notes here."]);
    expect(reported()).toEqual([]);
  });

  test("text_added_into_a_hidden_root_is_read_and_waits_to_be_shown", async () => {
    const { doc, stop, reported } = watchedPage(
      '<main><div id="menu" class="collapsed"></div></main>',
    );

    doc.getElementById("menu")?.append(doc.createTextNode("Appearance settings"));
    await settle();
    stop();

    expect(reported()).toEqual(["Appearance settings"]);
  });
});

describe("BlockWatcher on a burst", () => {
  test("a_burst_is_announced_in_short_slices_without_losing_or_repeating_a_block", async () => {
    const doc = new DOMParser().parseFromString(
      "<!doctype html><html><body><main></main></body></html>",
      "text/html",
    );
    const { ports } = harness(true, 1);
    const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: ports });
    const events = listener();
    const texts = Array.from({ length: 100 }, (_, index) => `Paragraph ${index}`);
    surface.scan();
    const stop = surface.watch(events);

    for (const text of texts) {
      const paragraph = doc.createElement("p");

      paragraph.append(text);
      doc.querySelector("main")?.append(paragraph);
    }
    for (let frame = 0; frame < 10; frame += 1) await settle();
    stop();
    const slices = events.onBlocks.mock.calls.map(([blocks]) => blocks.map(textOf));

    expect(Math.max(...slices.map(({ length }) => length))).toBeLessThanOrEqual(10);
    expect(slices.flat()).toEqual(texts);
  });

  test("text_removed_while_the_page_is_read_is_left_out_and_the_order_of_the_site_is_kept", async () => {
    const doc = new DOMParser().parseFromString(
      "<!doctype html><html><body><main></main></body></html>",
      "text/html",
    );
    const { ports } = harness(true, 5);
    const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: ports });
    const read: Block[] = [];
    const added = doc.createElement("div");
    surface.scan();
    const stop = surface.watch({ ...listener(), onBlocks: (blocks) => read.push(...blocks) });

    added.innerHTML = `${"<p>Filler</p>".repeat(6)}Tail <span>draft</span><p>First</p><p>Second</p>`;
    doc.querySelector("main")?.append(added);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const readBefore = read.map(textOf);
    added.querySelector("span")?.remove();
    for (let frame = 0; frame < 10; frame += 1) await settle();
    const tail = read.find((block) => textOf(block).startsWith("Tail"));

    if (tail) surface.commit({ blockId: tail.id, kind: "structured", nodes: tail.nodes });

    added.querySelector("p:last-child")?.before("Inserted");
    const order = added.textContent;
    surface.show("original");
    stop();

    expect(readBefore.some((text) => text.startsWith("Tail"))).toBe(false);
    expect(tail && textOf(tail)).toBe("Tail");
    expect(added.textContent).toBe(order);
  });
});

describe("BlockWatcher on a page that changes its own text", () => {
  const CALM = 1000;

  const translatedPage = (body: string) => {
    const doc = new DOMParser().parseFromString(
      `<!doctype html><html><head><style>.off{display:none}</style></head><body>${body}</body></html>`,
      "text/html",
    );
    const { ports, near, viewport, advance } = harness(true);
    const surface = new DomPageSurface({ doc, window, ids: idSource(), observers: ports });
    const events = listener();
    const read: Block[] = [];
    const translate = (blocks: Block[]): void => {
      for (const block of blocks) {
        const nodes = block.nodes.map((node) =>
          node.kind === "text" && /\p{L}/u.test(node.text)
            ? { ...node, text: node.text.toUpperCase() }
            : node,
        );

        surface.commit({ blockId: block.id, kind: "structured", nodes });
      }
    };
    const initial = surface.scan();
    const stop = surface.watch({
      ...events,
      onBlocks: (blocks) => {
        read.push(...blocks);
        translate(blocks);
      },
    });
    const pass = async (ms: number): Promise<void> => {
      await settle();
      advance(ms);
      await settle();
    };
    const detached = (): string[] =>
      events.onDetached.mock.calls.flatMap(([ids]) => ids.map((id) => id.value));

    translate(initial);

    return { doc, surface, initial, read, stop, pass, detached, near, viewport };
  };

  const paragraphOf = (doc: Document): HTMLElement => {
    const paragraph = doc.querySelector("p");

    if (!paragraph) throw new Error("The page has no paragraph.");

    return paragraph;
  };

  const setText = (node: Node | null, text: string): void => {
    if (node instanceof Text) node.data = text;
  };

  test.each<[string, (doc: Document, pass: () => Promise<void>) => unknown, string]>([
    ["replaced_in_place", (doc) => setText(paragraphOf(doc).firstChild, "Read less"), "Read less"],
    ["extended", (doc) => paragraphOf(doc).append(" and more"), "Read me and more"],
    [
      "streamed_into_the_same_node",
      (doc) => setText(paragraphOf(doc).firstChild, "Read me and more"),
      "Read me and more",
    ],
    [
      "that_begins_like_the_translation",
      (doc) => setText(paragraphOf(doc).firstChild, "READ MEmoirs"),
      "READ MEmoirs",
    ],
    [
      "removed_then_put_back",
      async (doc, pass) => {
        const paragraph = paragraphOf(doc);
        paragraph.remove();
        await pass();
        doc.body.append(paragraph);
      },
      "Read me",
    ],
    [
      "in_a_new_body",
      (doc) => {
        const body = doc.createElement("body");
        body.innerHTML = "<p>Next page</p>";
        doc.documentElement.replaceChild(body, doc.body);
      },
      "Next page",
    ],
  ])(
    "text_%s_is_translated_once_and_the_original_is_the_current_one",
    async (_case, change, expected) => {
      const { doc, surface, initial, read, stop, pass, detached } =
        translatedPage("<p>Read me</p>");

      await change(doc, () => pass(CALM));
      await pass(CALM);
      await pass(CALM);
      const translated = paragraphOf(doc).textContent;
      surface.show("original");
      const original = paragraphOf(doc).textContent;
      stop();

      expect(translated).toBe(expected.toUpperCase());
      expect(original).toBe(expected);
      expect(read.map(textOf)).toEqual([expected]);
      expect(detached()).toEqual(initial.map(({ id }) => id.value));
    },
  );

  test.each<[string, (paragraph: HTMLElement, text: string) => void]>([
    ["the_same_node", (paragraph, text) => setText(paragraph.firstChild, text)],
    ["a_new_node", (paragraph, text) => paragraph.replaceChildren(text)],
    [
      "new_elements",
      (paragraph, text) => {
        paragraph.innerHTML = `<div>${text}</div>`;
      },
    ],
  ])("a_clock_that_never_stops_in_%s_is_read_a_few_times_only", async (_case, tick) => {
    const { doc, read, stop, pass } = translatedPage('<p id="clock">It is now 0 seconds</p>');

    for (let second = 1; second <= 60; second += 1) {
      tick(paragraphOf(doc), `It is now ${second} seconds`);
      await pass(1000);
    }
    const whileTicking = read.length;
    await pass(10_000);
    stop();

    expect(whileTicking).toBeLessThanOrEqual(4);
    expect(read.map(textOf).at(-1)).toBe("It is now 60 seconds");
  });

  test("the_same_text_written_again_keeps_the_translation", async () => {
    const { doc, read, stop, pass, detached } = translatedPage("<p>2026</p><p>Read me</p>");
    const text = doc.querySelectorAll("p")[1]?.firstChild ?? null;

    setText(text, text?.nodeValue ?? "");
    await pass(CALM);
    stop();

    expect(detached()).toEqual([]);
    expect(read).toEqual([]);
  });

  test("a_number_alone_in_its_element_changes_without_a_new_translation", async () => {
    const { doc, surface, initial, read, stop, pass } = translatedPage(
      "<p>Seen <b>12</b> times</p>",
    );

    setText(doc.querySelector("b")?.firstChild ?? null, "13");
    await pass(CALM);
    const translated = paragraphOf(doc).textContent;
    for (const { id, nodes } of initial)
      surface.commit({ blockId: id, kind: "structured", nodes: nodes.toReversed() });
    const again = paragraphOf(doc).textContent;
    surface.show("original");
    stop();

    expect([translated, again]).toEqual(["SEEN 13 TIMES", " times13Seen "]);
    expect(paragraphOf(doc).textContent).toBe("Seen 13 times");
    expect(read).toEqual([]);
  });

  test("a_translation_that_arrives_after_the_text_changed_is_refused", () => {
    const { doc, surface, initial, stop, detached } = translatedPage("<p>Read me</p>");
    const [block] = initial;

    setText(paragraphOf(doc).firstChild, "Read less");
    const late =
      block && surface.commit({ blockId: block.id, kind: "text-slots", texts: ["Lisez-moi"] });
    stop();

    expect(late?.isFailure).toBe(true);
    expect(paragraphOf(doc).textContent).toBe("Read less");
    expect(detached()).toEqual(initial.map(({ id }) => id.value));
  });

  test("a_block_that_shows_another_part_of_its_text_is_watched_through_it", async () => {
    const { doc, stop, pass, near, viewport } = translatedPage(
      '<p><a id="short">Short</a> <a id="long" class="off">Longer</a></p>',
    );
    const watched = (): string[] => [...(near()?.observed ?? [])].map(({ id }) => id);
    const before = watched();
    const [short, long] = [doc.getElementById("short"), doc.getElementById("long")];

    short?.classList.add("off");
    long?.classList.remove("off");
    if (short) {
      const gone = { ...entry(short, false), boundingClientRect: { width: 0, height: 0 } };
      near()?.emit([gone]);
      viewport()?.emit([gone]);
    }
    await pass(0);
    const after = watched();
    stop();

    expect([before, after]).toEqual([["short"], ["long"]]);
  });

  test("a_block_whose_translation_loses_its_first_link_is_still_seen_on_screen", async () => {
    const { doc, surface, initial, stop, pass, near, viewport } = translatedPage(
      '<p id="whole"><a id="first">Olive oil</a> is an oil</p>',
    );
    const watched = (): string[] => [...(near()?.observed ?? [])].map(({ id }) => id);
    const before = watched();
    const [block] = initial;
    const link = doc.getElementById("first");

    if (block)
      surface.commit({
        blockId: block.id,
        kind: "structured",
        nodes: [{ kind: "text", text: "L'huile d'olive est une huile" }],
      });

    if (link) {
      const gone = { ...entry(link, false), boundingClientRect: { width: 0, height: 0 } };
      near()?.emit([gone]);
      viewport()?.emit([gone]);
    }
    await pass(0);
    const after = watched();
    stop();

    expect([before, after]).toEqual([["first"], ["whole"]]);
  });
});
