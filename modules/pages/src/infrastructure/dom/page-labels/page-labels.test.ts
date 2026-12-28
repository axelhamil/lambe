import { afterEach, describe, expect, test } from "bun:test";
import type { Block } from "@lambe/translation/domain/text/block";
import { textSlots } from "@lambe/translation/domain/text/block-translation";
import { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { PageRoles } from "../page-text/page-roles";
import { DomPageSurface } from "../surface/dom-page-surface";
import type { ProximityEntry, WatcherPorts } from "../watching/block-watcher";
import { PageLabels } from "./page-labels";

const textOf = (block: Block): string => textSlots(block.nodes).join("|");

const frames = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30));

let stopWatching = (): void => {};

function open(body: string, title = "") {
  document.head.innerHTML = title === "" ? "" : `<title>${title}</title>`;
  document.body.innerHTML = body;

  const clock = { now: 0 };
  const alarms = new Map<() => void, number>();
  const sights: ((entries: ProximityEntry[]) => void)[] = [];
  const targets = new Set<Element>();
  const ports: WatcherPorts = {
    mutations: (callback) => new MutationObserver(callback),
    intersections: (callback) => {
      sights.push(callback);

      return {
        observe: (target) => targets.add(target),
        unobserve: (target) => targets.delete(target),
        disconnect: () => targets.clear(),
      };
    },
    nextFrame: (callback) => {
      setTimeout(callback, 0);
    },
    after: (ms, callback) => {
      alarms.set(callback, clock.now + ms);
    },
    now: () => clock.now,
  };
  let next = 0;
  const ids = (): BlockId => BlockId.create(`b${++next}`).getValue();
  const surface = new DomPageSurface({ doc: document, window, ids, observers: ports });
  const blocks = surface.scan();
  const late: Block[] = [];
  const gone: string[] = [];
  const near = new Map<string, number | undefined>();

  stopWatching = surface.watch({
    onBlocks: (found) => late.push(...found),
    onProximity: (id, rank) => near.set(id.value, rank.toUndefined()),
    onDetached: (lost) => gone.push(...lost.map(({ value }) => value)),
  });

  const translate = (found: Block[]): void => {
    for (const { id, nodes } of found)
      surface.commit({
        blockId: id,
        kind: "structured",
        nodes: nodes.map((node) =>
          node.kind === "text" ? { ...node, text: `${node.text.toUpperCase()}!` } : node,
        ),
      });
  };

  const wait = async (ms: number): Promise<void> => {
    await frames();
    clock.now += ms;

    for (const [ring, at] of [...alarms]) {
      if (at > clock.now) continue;

      alarms.delete(ring);
      ring();
    }

    await frames();
  };

  const see = (isIntersecting: boolean): void => {
    for (const report of sights) report([...targets].map((target) => ({ target, isIntersecting })));
  };

  return { surface, blocks, late, gone, near, translate, wait, see };
}

const element = (selector: string): Element => {
  const found = document.querySelector(selector);

  if (!found) throw new Error(`${selector} is not on the page`);

  return found;
};

const shown = (selector: string, attribute: string): string | null =>
  element(selector).getAttribute(attribute);

const pageHtml = (): string => document.documentElement.outerHTML;

afterEach(() => {
  stopWatching();
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

describe("page labels", () => {
  test("title_placeholders_and_input_buttons_are_translated_then_restored_exactly", () => {
    const { surface, blocks, translate } = open(
      `<p>Main text</p>
      <input placeholder="  Search the docs ">
      <textarea placeholder="First line\n\nSecond line"></textarea>
      <input type="submit" value="Send it"><input type="reset" value="Start over">`,
      "\n  Reading a page\n",
    );
    const before = pageHtml();

    expect(blocks.map((block) => [textOf(block), block.role])).toEqual([
      ["Main text", "main"],
      ["Reading a page", "menu"],
      ["Search the docs", "menu"],
      ["First line|Second line", "menu"],
      ["Send it", "menu"],
      ["Start over", "menu"],
    ]);

    translate(blocks);

    expect(document.title).toBe("READING A PAGE!");
    expect(shown("input", "placeholder")).toBe("SEARCH THE DOCS!");
    expect(shown("textarea", "placeholder")).toBe("FIRST LINE!\n\nSECOND LINE!");
    expect(shown('[type="submit"]', "value")).toBe("SEND IT!");
    expect(surface.readBrief().title).toBe("Reading a page");

    const translated = pageHtml();

    surface.show("original");
    expect(pageHtml()).toBe(before);

    surface.show("translated");
    expect(pageHtml()).toBe(translated);
  });

  test("what_the_visitor_typed_and_what_the_form_sends_are_never_read_nor_changed", () => {
    const { blocks, translate } = open(
      `<form>
        <input name="q" placeholder="Search here" value="default words">
        <input type="hidden" name="step" value="Second step">
        <input type="submit" name="action" value="Save draft">
        <input type="submit" value="Publish now">
      </form>`,
    );
    const field = element("input");

    if (field instanceof HTMLInputElement) field.value = "typed words";

    translate(blocks);

    expect(blocks.map(textOf)).toEqual(["Search here", "Publish now"]);
    expect(field).toHaveProperty("value", "typed words");
    expect(shown("[name=action]", "value")).toBe("Save draft");
    expect(shown("[name=step]", "value")).toBe("Second step");
  });

  test("a_button_that_gets_a_name_gets_its_value_back_before_the_form_is_sent", async () => {
    const { blocks, gone, translate, wait } = open('<input type="submit" value="Save draft">');

    translate(blocks);
    element("input").setAttribute("name", "action");
    await Promise.resolve();

    expect(shown("input", "value")).toBe("Save draft");

    await wait(1000);
    expect(shown("input", "value")).toBe("Save draft");
    expect(gone).toEqual(["b1"]);
  });

  test("protected_parts_and_wordless_labels_are_left_alone", () => {
    const { blocks } = open(
      `<input translate="no" placeholder="Protected field">
      <div class="notranslate"><input placeholder="Protected parent"></div>
      <div contenteditable="true"><textarea placeholder="Inside an editor"></textarea></div>
      <pre><input type="button" value="Inside code"></pre>
      <input placeholder="0.00"><input type="submit">`,
    );

    expect(blocks).toEqual([]);
  });

  test("a_title_changed_by_the_site_wins_and_is_never_replaced_by_an_old_one", async () => {
    const { surface, blocks, late, gone, translate, wait } = open("", "Inbox");

    translate(blocks);
    document.title = "(3) Inbox";
    surface.show("original");
    expect(document.title).toBe("(3) Inbox");

    surface.show("translated");
    expect(document.title).toBe("(3) Inbox");

    await wait(1000);
    expect(gone).toEqual(["b1"]);
    expect(late.map(textOf)).toEqual(["(3) Inbox"]);

    translate(late);
    expect(document.title).toBe("(3) INBOX!");

    surface.show("original");
    expect(document.title).toBe("(3) Inbox");
  });

  test("a_late_translation_never_covers_what_the_site_wrote_meanwhile", () => {
    const { blocks, translate } = open('<input placeholder="Search here">');

    element("input").setAttribute("placeholder", "Search again");
    translate(blocks);

    expect(shown("input", "placeholder")).toBe("Search again");
  });

  test("a_title_that_changes_every_second_is_not_sent_each_time", async () => {
    const { late, wait } = open("", "Sale ends in 60 seconds");

    for (let left = 59; left > 29; left -= 1) {
      document.title = `Sale ends in ${left} seconds`;
      await wait(1000);
    }

    expect(late.length).toBeLessThan(4);
  });

  test("a_site_that_keeps_writing_its_own_title_back_is_left_alone", async () => {
    const { blocks, late, translate, wait } = open("", "Held title");
    let writes = 0;

    translate(blocks);

    for (let round = 0; round < 10; round += 1) {
      const waiting = late.splice(0);

      translate(waiting);
      writes += waiting.length;
      document.title = "Held title";
      await wait(60_000);
    }

    expect(writes).toBe(2);
    expect(document.title).toBe("Held title");
  });

  test("labels_added_later_are_read_and_removed_ones_leave_with_their_own_text", async () => {
    const { blocks, late, gone, translate, wait } = open(
      '<input placeholder="Search here"><div id="host"></div>',
    );
    const first = element("input");
    const inner = document.createElement("input");

    translate(blocks);
    inner.placeholder = "In a component";
    first.remove();
    document.body.append(document.createElement("section"));
    element("section").innerHTML = '<label><input placeholder="Added later"></label>';
    element("#host").attachShadow({ mode: "open" }).append(inner);
    element("section").append(element("#host"));
    await wait(1000);

    expect(first.getAttribute("placeholder")).toBe("Search here");
    expect(gone).toEqual(["b1"]);
    expect(late.map(textOf).sort()).toEqual(["Added later", "In a component"]);
  });

  test("the_title_is_near_even_when_the_top_of_the_page_is_not", async () => {
    const { blocks, near, see } = open('<input placeholder="Search here">', "Reading a page");

    await frames();
    expect(near.size).toBe(0);

    see(false);
    await frames();

    expect(blocks.map(({ id }) => near.get(id.value))).toEqual([0, undefined]);
    expect(near.size).toBe(2);
  });

  test("the_tab_title_and_the_search_fields_of_github_are_left_out", () => {
    document.head.innerHTML = "<title>Pull requests</title>";
    document.body.innerHTML = `<nav><input placeholder="Find a file"></nav>
      <main><input placeholder="Search issues"><textarea placeholder="Leave a comment"></textarea></main>`;

    const ids = (): BlockId => BlockId.create("b1").getValue();
    const roles = new PageRoles(document, () => "https://github.com/acme/widget");

    roles.learn(document);

    const labels = new PageLabels({ doc: document, ids, roles }).scan();

    expect(labels.map(({ block }) => [textOf(block), block.role])).toEqual([
      ["Pull requests", "never"],
      ["Find a file", "never"],
      ["Search issues", "never"],
      ["Leave a comment", "menu"],
    ]);
  });
});
