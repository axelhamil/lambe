import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { textSlots } from "@lambe/translation/domain/text/block-translation";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { toMarkup } from "@lambe/translation/domain/text/markup";
import { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { reflowLines } from "../../../domain/comment/comment-reflow";
import { BlockReader } from "./block-reader";
import type { ReadBlock } from "./read-block";

const fixture = async (name: string): Promise<Document> => {
  const html = await readFile(
    new URL(`../../../../../../packages/translation/fixtures/${name}`, import.meta.url),
    "utf8",
  );

  return new DOMParser().parseFromString(html, "text/html");
};

const htmlDocument = (body: string): Document =>
  new DOMParser().parseFromString(`<!doctype html><html><body>${body}</body></html>`, "text/html");

const readerFor = (doc: Document): BlockReader => {
  let next = 0;

  return new BlockReader(doc, () => {
    next += 1;

    return BlockId.create(`b${next}`).getValue();
  });
};

const textOf = (read: ReadBlock): string => textSlots(read.block.nodes).join("").trim();

const blockWithText = (reads: ReadBlock[], text: string): ReadBlock | undefined =>
  reads.find((read) => textOf(read).includes(text));

const topLevelKinds = (nodes: InlineNode[]): string[] => nodes.map((node) => node.kind);

describe("BlockReader on the GitHub fixture", () => {
  test("finds_headings_paragraphs_and_list_items", async () => {
    const doc = await fixture("github-fork-a-repo.html");

    const reads = readerFor(doc).read(doc);

    expect(reads.length).toBeGreaterThan(20);
    expect(reads.some((read) => textOf(read) === "Fork a repository")).toBe(true);
    expect(blockWithText(reads, "lets you propose changes to a project")).toBeDefined();
  });

  test("no_block_scope_is_inside_pre_code_kbd_samp_or_svg", async () => {
    const doc = await fixture("github-fork-a-repo.html");

    const reads = readerFor(doc).read(doc);

    const inside = reads
      .flatMap((read) => [...read.scope, ...read.textNodes])
      .filter((node) => {
        const parent = node.parentElement;

        return parent?.closest("pre, code, kbd, samp, svg") !== null;
      });

    expect(inside.length).toBe(0);
  });

  test("inline_code_becomes_an_atom_and_its_node_is_the_original_node", async () => {
    const doc = await fixture("github-fork-a-repo.html");
    const code = [...doc.querySelectorAll("p code")].find(
      (el) => el.textContent === "gh repo fork",
    );

    const reads = readerFor(doc).read(doc);

    const owner = reads.find((read) => [...read.atoms.values()].some((node) => node === code));

    expect(code).toBeDefined();
    expect(owner).toBeDefined();
    expect(topLevelKinds(owner?.block.nodes ?? [])).toContain("atom");
    expect(owner && textOf(owner)).not.toContain("gh repo fork");
  });

  test("link_whose_text_is_a_url_is_an_atom_and_ordinary_link_is_a_group", async () => {
    const doc = await fixture("github-fork-a-repo.html");
    const links = [...doc.querySelectorAll("p a")];
    const pathLink = links.find((el) => el.textContent === "octocat/Spoon-Knife");
    const ordinaryLink = links.find((el) => el.textContent === "About forks");

    const reads = readerFor(doc).read(doc);

    const atoms = reads.flatMap((read) => [...read.atoms.values()]);
    const groups = reads.flatMap((read) => [...read.groups.values()]);

    expect(pathLink).toBeDefined();
    expect(ordinaryLink).toBeDefined();
    expect(atoms.some((node) => node === pathLink)).toBe(true);
    expect(groups.some((node) => node === ordinaryLink)).toBe(true);
  });

  test("second_read_of_the_same_root_returns_no_duplicates", async () => {
    const doc = await fixture("github-fork-a-repo.html");
    const reader = readerFor(doc);

    const first = reader.read(doc);
    const second = reader.read(doc);

    expect(first.length).toBeGreaterThan(0);
    expect(second.map(textOf)).toEqual([]);
  });

  test("read_does_not_mutate_the_document", async () => {
    const doc = await fixture("github-fork-a-repo.html");
    const before = doc.documentElement.outerHTML;

    readerFor(doc).read(doc);

    expect(doc.documentElement.outerHTML).toBe(before);
  });
});

describe("BlockReader exclusions", () => {
  test("translate_no_and_notranslate_are_excluded", () => {
    const doc = htmlDocument(
      `<p>Open the <span translate="no">Lambe Panel</span> menu.</p>
       <div class="notranslate"><p>Brand name stays</p></div>
       <section translate="no"><h2>Frozen heading</h2></section>
       <p>Keep <b class="notranslate">Octocat</b> as is.</p>`,
    );

    const reads = readerFor(doc).read(doc);

    const texts = reads.map(textOf);

    expect(texts).toEqual(["Open the  menu.", "Keep  as is."]);
    expect(reads[0]?.atoms.get(1)).toBe(doc.querySelector("span[translate]") ?? undefined);
  });

  test("runs_without_a_letter_are_ignored", () => {
    const doc = htmlDocument("<p>42 %</p><p>- 2026 -</p><p>Fork it</p>");

    const reads = readerFor(doc).read(doc);

    expect(reads.map(textOf)).toEqual(["Fork it"]);
  });
});

describe("BlockReader on highlighted code", () => {
  test("highlighted_comment_in_pre_is_a_block_with_marker_split_and_plain_code_is_not", async () => {
    const doc = await fixture("react-like-page.html");
    const comment = doc.querySelector("pre .pl-c");

    const reads = readerFor(doc).read(doc);

    const inPre = reads.filter((read) =>
      read.scope.some((node) => node.parentElement?.closest("pre")),
    );
    const hash = inPre.find((read) => read.scope[0] === comment);
    const body = hash?.textNodes[0];

    expect(inPre).toHaveLength(2);
    expect(hash?.block.nodes).toEqual([{ kind: "text", text: "fetch the upstream branches" }]);
    expect(body && hash?.commentAffixes.get(body)).toEqual({
      prefix: " ",
      suffix: "",
      separators: [],
      lineLengths: [27],
    });
    expect(reads.some((read) => textOf(read).includes("git push"))).toBe(false);
    expect(reads.some((read) => textOf(read).includes("git fetch"))).toBe(false);
  });

  test("multi_line_comment_is_one_sentence_and_inner_markers_stay_out_of_the_body", async () => {
    const doc = await fixture("react-like-page.html");

    const reads = readerFor(doc).read(doc);

    const merge = blockWithText(reads, "merge the default branch");
    const text = merge?.textNodes[0];
    const affix = text && merge?.commentAffixes.get(text);

    expect(merge?.block.nodes).toEqual([
      { kind: "text", text: "merge the default branch into your local copy" },
    ]);
    expect(affix).toEqual({
      prefix: "/* ",
      suffix: " */",
      separators: ["\n * "],
      lineLengths: [24, 20],
    });

    const lines = affix
      ? reflowLines("merge the default branch into your local copy", affix.lineLengths)
      : [];
    const rebuilt = affix
      ? `${affix.prefix}${lines.map((line, index) => `${line}${affix.separators[index] ?? ""}`).join("")}${affix.suffix}`
      : "";

    expect(rebuilt).toBe(text?.nodeValue ?? "");
  });

  test("comment_in_code_under_notranslate_or_translate_no_is_still_read", () => {
    const doc = htmlDocument(
      `<div class="highlight notranslate"><pre><span class="pl-c"># fetch the upstream branches</span>
git fetch</pre></div>
       <pre translate="no"><code><span class="hljs-comment">// merge the changes</span></code></pre>`,
    );

    const reads = readerFor(doc).read(doc);

    expect(reads.map(textOf)).toEqual(["fetch the upstream branches", "merge the changes"]);
  });

  test("comment_under_contenteditable_or_hard_exclusion_is_never_read", () => {
    const doc = htmlDocument(
      `<div contenteditable="true"><pre><span class="cm-comment">// user typed this</span></pre></div>
       <textarea>// draft</textarea>
       <div translate="no"><svg><foreignObject><pre><span class="pl-c"># in svg</span></pre></foreignObject></svg></div>`,
    );
    const reader = readerFor(doc);
    const editable = doc.querySelector("[contenteditable] pre");

    expect(reader.read(doc).map(textOf)).toEqual([]);
    expect(editable && reader.read(editable).map(textOf)).toEqual([]);
  });

  test("blank_interior_comment_line_stays_blank_and_separators_are_kept", () => {
    const doc = htmlDocument(
      '<pre><span class="hljs-comment">/* first para here\n *\n * second para here */</span></pre>',
    );

    const [read] = readerFor(doc).read(doc);
    const text = read?.textNodes[0];
    const affix = text && read?.commentAffixes.get(text);
    const lines = affix
      ? reflowLines("premier paragraphe second paragraphe", affix.lineLengths)
      : [];
    const rebuilt = affix
      ? `${affix.prefix}${lines.map((line, index) => `${line}${affix.separators[index] ?? ""}`).join("")}${affix.suffix}`
      : "";

    expect(read?.block.nodes).toEqual([{ kind: "text", text: "first para here second para here" }]);
    expect(affix?.lineLengths).toEqual([15, 0, 16]);
    expect(rebuilt).toBe("/* premier paragraphe\n *\n * second paragraphe */");
  });

  test("code_container_whose_class_mentions_comment_is_not_a_comment", () => {
    const doc = htmlDocument(
      '<pre class="comment-box">const x = 1; // set the value</pre><code class="comment">let y = 2;</code>',
    );

    const reads = readerFor(doc).read(doc);

    expect(reads.map(textOf)).toEqual([]);
  });
});

describe("BlockReader text and claims", () => {
  test("no_break_spaces_survive_whitespace_collapse", () => {
    const doc = htmlDocument("<p>Press Ctrl\u00a0+\u00a0C, 10\u202fMB\n   now</p>");

    const reads = readerFor(doc).read(doc);

    expect(reads.map(textOf)).toEqual(["Press Ctrl\u00a0+\u00a0C, 10\u202fMB now"]);
  });

  test("sub_root_read_after_the_document_returns_no_claimed_text", () => {
    const doc = htmlDocument("<p>Use the <b>fork <i>button</i></b> now.</p>");
    const reader = readerFor(doc);
    const bold = doc.querySelector("b");
    const italic = doc.querySelector("i");

    const first = reader.read(doc);

    expect(first.map(textOf)).toEqual(["Use the fork button now."]);
    expect(bold && reader.read(bold).map(textOf)).toEqual([]);
    expect(italic && reader.read(italic).map(textOf)).toEqual([]);
  });

  test("document_read_after_a_sub_root_skips_runs_with_claimed_text", () => {
    const doc = htmlDocument("<p>Use the <b>fork</b> now.</p><p>Second paragraph</p>");
    const reader = readerFor(doc);
    const bold = doc.querySelector("b");

    const first = bold ? reader.read(bold) : [];
    const second = reader.read(doc);

    expect(first.map(textOf)).toEqual(["fork"]);
    expect(second.map(textOf)).toEqual(["Second paragraph"]);
  });

  test("datalist_option_and_head_are_not_read", () => {
    const doc = new DOMParser().parseFromString(
      '<html><head><title>Page title</title></head><body><datalist id="x"><option>Hidden choice</option></datalist><p>Visible text</p></body></html>',
      "text/html",
    );
    const reader = readerFor(doc);

    expect(reader.read(doc.head).map(textOf)).toEqual([]);
    expect(reader.read(doc).map(textOf)).toEqual(["Visible text"]);
  });
});

const roleOf = (reads: ReadBlock[], text: string): string | undefined =>
  blockWithText(reads, text)?.block.role;

describe("BlockReader roles", () => {
  test("nav_header_aside_and_role_landmarks_are_menus", () => {
    const doc = htmlDocument(
      '<header><span>Site name here</span></header><nav><span>Products overview</span></nav><aside>Related reading</aside><div role="toolbar">Bold and italic</div><div role="search">Search the docs</div><footer>Copyright notice</footer><label>Your email</label><main><p>Body text</p></main>',
    );

    const reads = readerFor(doc).read(doc);

    for (const text of [
      "Site name here",
      "Products overview",
      "Related reading",
      "Bold and italic",
      "Search the docs",
      "Copyright notice",
      "Your email",
    ])
      expect(roleOf(reads, text)).toBe("menu");

    expect(roleOf(reads, "Body text")).toBe("main");
  });

  test("article_header_and_section_footer_are_main_text", () => {
    const doc = htmlDocument(
      "<article><header><h1>Release notes</h1></header><p>What changed</p></article><main><section><footer>Section summary</footer></section></main>",
    );

    const reads = readerFor(doc).read(doc);

    expect(roleOf(reads, "Release notes")).toBe("main");
    expect(roleOf(reads, "What changed")).toBe("main");
    expect(roleOf(reads, "Section summary")).toBe("main");
  });

  test("block_made_only_of_links_is_a_menu", () => {
    const doc = htmlDocument(
      '<main><div><a href="/a">Home</a> <a href="/b">Guides</a></div><p><button>Show more</button></p></main>',
    );

    const reads = readerFor(doc).read(doc);

    expect(roleOf(reads, "Home")).toBe("menu");
    expect(roleOf(reads, "Show more")).toBe("menu");
  });

  test("paragraph_with_an_inline_link_is_main_text", () => {
    const doc = htmlDocument(
      '<main><p>Read the <a href="/guide">setup guide</a> first.</p></main>',
    );

    const reads = readerFor(doc).read(doc);

    expect(roleOf(reads, "setup guide")).toBe("main");
  });

  test("markdown_body_is_main_text_and_the_rest_of_the_page_is_not", async () => {
    const doc = await fixture("repo-blob-readme.html");

    const reads = readerFor(doc).read(doc);

    expect(roleOf(reads, "Widget is a small library")).toBe("main");
    expect(roleOf(reads, "Incremental redraws")).toBe("main");
    expect(roleOf(reads, "128 lines")).toBe("side");

    for (const text of ["Pull requests", "README.md", "Raw", "Edit", "main", "Document the retry"])
      expect(roleOf(reads, text)).toBe("menu");
  });
});

describe("BlockReader on visually hidden text", () => {
  test("text_hidden_until_shown_is_still_a_block_so_it_is_ready_when_revealed", () => {
    const doc = htmlDocument(
      '<main><div style="display: none"><p>Collapsed menu entry</p></div><p style="visibility: hidden">Invisible label</p><p hidden>Hidden attribute text</p><p>Shown paragraph</p></main>',
    );

    const texts = readerFor(doc).read(doc).map(textOf);

    expect(texts).toEqual([
      "Collapsed menu entry",
      "Invisible label",
      "Hidden attribute text",
      "Shown paragraph",
    ]);
  });

  test("inline_text_hidden_by_a_parent_class_is_part_of_its_paragraph", () => {
    const doc = htmlDocument(
      '<style>.c .more{display:none}</style><p class="c">Intro <span class="more">suite</span> fin.</p>',
    );

    const texts = readerFor(doc).read(doc).map(textOf);

    expect(texts).toEqual(["Intro suite fin."]);
  });

  test("aria_hidden_text_still_shown_on_screen_is_a_block", () => {
    const doc = htmlDocument(
      '<main><div aria-hidden="true"><p>Decorative tagline</p></div><p>Shown paragraph</p></main>',
    );

    const texts = readerFor(doc).read(doc).map(textOf);

    expect(texts).toEqual(["Decorative tagline", "Shown paragraph"]);
  });

  test("screen_reader_only_text_is_not_a_block_by_class_or_computed_clip", () => {
    const doc = htmlDocument(
      '<style>.toggle-label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(1px,1px,1px,1px)}.skip-label{position:absolute;clip-path:inset(50%)}</style><main><h2>History<span class="toggle-label">Toggle History subsection</span></h2><p class="sr-only">Only for readers one</p><p class="visually-hidden">Only for readers two</p><p class="screen-reader-text">Only for readers three</p><p class="skip-label">Skip to content</p><p>Shown paragraph</p></main>',
    );

    const texts = readerFor(doc).read(doc).map(textOf);

    expect(texts).toEqual(["History", "Shown paragraph"]);
  });

  test("edit_section_links_are_left_out_of_the_heading", () => {
    const doc = htmlDocument(
      '<main><h2>Geography<span class="mw-editsection"><span>[</span><a href="?action=edit">edit</a><span>]</span></span></h2></main>',
    );

    const texts = readerFor(doc).read(doc).map(textOf);

    expect(texts).toEqual(["Geography"]);
  });
});

describe("BlockReader roles of low value regions", () => {
  test("reference_lists_and_endnotes_are_menus", () => {
    const doc = htmlDocument(
      '<main><p>Body text</p><div class="mw-references-wrap"><ol class="references"><li>Smith 2004, p. 12</li></ol></div><div class="reflist"><p>Jones 1999</p></div><section role="doc-endnotes"><ol><li>Endnote source</li></ol></section></main>',
    );

    const reads = readerFor(doc).read(doc);

    for (const text of ["Smith 2004", "Jones 1999", "Endnote source"])
      expect(roleOf(reads, text)).toBe("menu");

    expect(roleOf(reads, "Body text")).toBe("main");
  });

  test("navboxes_are_menus", () => {
    const doc = htmlDocument(
      '<main><p>Body text</p><div class="navbox"><table><tr><th>Cities of California</th><td>Long Beach and Pasadena</td></tr></table></div></main>',
    );

    const reads = readerFor(doc).read(doc);

    expect(roleOf(reads, "Cities of California")).toBe("menu");
    expect(roleOf(reads, "Long Beach and Pasadena")).toBe("menu");
  });
});

const shapeOf = (body: string): string => {
  const doc = htmlDocument(body);
  const [read] = readerFor(doc).read(doc);

  return toMarkup(read?.block.nodes ?? []).replace(/(<\/?[gx])\d+/g, "$1");
};

describe("BlockReader markup weight", () => {
  test("whitespace_only_and_hidden_empty_inline_elements_cost_no_tag", () => {
    const shape = shapeOf(
      '<p>Hello<span> </span>world<span class="sep">\u00a0</span><link href="/x"> <b>now</b></p>',
    );

    expect(shape).toBe("Hello world\u00a0 <g>now</g>");
  });

  test("nested_groups_without_text_of_their_own_collapse_into_one", () => {
    const shape = shapeOf(
      '<p>See <span class="nowrap"><a href="/page"><b>the page</b></a></span> now.</p>',
    );

    expect(shape).toBe("See <g>the page</g> now.");
  });

  test("plain_wrappers_are_dropped_while_links_emphasis_code_and_styled_text_keep_their_tags", () => {
    const shape = shapeOf(
      '<p><a href="/a">Link</a><span class="geo">34.05</span><em>stress</em> and <span>plain</span> text <code>x()</code> <span class="note">kept</span> here <span style="display:none">hidden</span></p>',
    );

    expect(shape).toBe(
      "<g>Link</g>34.05<g>stress</g> and plain text <x/> <g>kept</g> here <g>hidden</g>",
    );
  });
});

describe("BlockReader languages", () => {
  test("a_block_carries_the_language_its_element_declares_only_when_it_can_be_trusted", () => {
    const doc = new DOMParser().parseFromString(
      `<!doctype html><html lang="en"><body>
        <p>Page language</p>
        <p lang="fr-CA">Texte cité</p>
        <ul><li><a lang="de">Deutsch</a></li></ul>
        <p lang="en-GB">Same as the page</p>
        <p lang="not a code">Broken value</p>
        <p>Mixed <i lang="fr">bonjour</i> sentence</p>
        <main lang="es"><p>Whole page wrapper</p></main>
      </body></html>`,
      "text/html",
    );

    const languages = readerFor(doc)
      .read(doc)
      .map(({ block }) => block.language.map(({ value }) => value).toUndefined());

    expect(languages).toEqual([
      undefined,
      "fr-CA",
      "de",
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});

describe("text typed by the reader", () => {
  const textsOf = (reads: ReadBlock[]): string[] => reads.map(textOf);

  const searchField = (mirror: string): string =>
    `<div class="box"><div aria-hidden="true" id="mirror">${mirror}</div><div><input value="is:issue label:ideas crash"></div></div>`;

  test("the_hidden_copy_of_a_field_is_never_read", () => {
    const doc = htmlDocument(
      `${searchField("<span>is</span><span>:</span><span>issue</span> <span>label:ideas crash</span>")}<p>Open issues</p>`,
    );

    expect(textsOf(readerFor(doc).read(doc))).toEqual(["Open issues"]);
  });

  test("the_copy_stays_unread_while_it_is_one_word_behind_the_field", () => {
    const doc = htmlDocument(searchField("is:issue label:ideas"));

    expect(textsOf(readerFor(doc).read(doc))).toEqual([]);
  });

  test("a_copy_once_found_stays_unread_whatever_is_typed_next", () => {
    const doc = htmlDocument(searchField("is:issue label:ideas crash"));
    const reader = readerFor(doc);
    const mirror = doc.querySelector("#mirror");
    reader.read(doc);

    if (mirror) mirror.innerHTML = "<span>something else entirely</span>";

    const kinds = mirror ? [...reader.walkOwnText(mirror)].map(({ kind }) => kind) : ["no mirror"];

    expect(kinds.filter((kind) => kind !== "nothing")).toEqual([]);
  });

  test("the_hidden_copy_of_a_text_area_is_never_read", () => {
    const doc = htmlDocument(
      '<div><div aria-hidden="true">Dear team, the build is broken</div><textarea>Dear team, the build is broken</textarea></div>',
    );

    expect(textsOf(readerFor(doc).read(doc))).toEqual([]);
  });

  const COPY = '<div aria-hidden="true">my private draft</div>';

  const FIELD = "<textarea>my private draft</textarea>";

  const inShadow = (tag: string, shadow: string, light = ""): HTMLElement => {
    const host = document.createElement(tag);

    host.innerHTML = light;
    host.attachShadow({ mode: "open" }).innerHTML = shadow;

    return host;
  };

  const readWith = (...nodes: Node[]): string[] => {
    const doc = htmlDocument("<main><p>Open issues</p><div id='form'></div></main>");

    doc.querySelector("#form")?.append(...nodes);

    return textsOf(readerFor(doc).read(doc));
  };

  test("the_copy_of_a_field_stays_unread_on_either_side_of_a_shadow_root", () => {
    const nested = inShadow("note-area", `${COPY}<p>Shown help</p>`);
    const copy = document.createRange().createContextualFragment(COPY);

    nested.shadowRoot?.append(inShadow("text-field", FIELD));

    expect({
      sameRoot: readWith(inShadow("note-area", `${FIELD}${COPY}`)),
      fieldDeeper: readWith(nested),
      copyDeeper: readWith(
        inShadow("text-copy", COPY),
        document.createRange().createContextualFragment(FIELD),
      ),
      copyOutside: readWith(inShadow("text-field", FIELD), copy),
      copySlotted: readWith(inShadow("text-field", `${FIELD}<slot></slot>`, COPY)),
    }).toEqual({
      sameRoot: ["Open issues"],
      fieldDeeper: ["Open issues", "Shown help"],
      copyDeeper: ["Open issues"],
      copyOutside: ["Open issues"],
      copySlotted: ["Open issues"],
    });
  });

  test("other_text_marked_aria_hidden_in_a_shadow_root_is_still_read", () => {
    const host = inShadow("note-area", `${FIELD}<div aria-hidden="true">Write your note</div>`);

    expect(readWith(host)).toEqual(["Open issues", "Write your note"]);
  });

  test("visible_text_marked_aria_hidden_is_still_read_even_beside_a_field", () => {
    const doc = htmlDocument(
      '<div><span aria-hidden="true">Email address</span><input value="ada@example.org"></div><section><h2 aria-hidden="true">Our prices</h2><form><input type="radio" value="Our prices"></form></section>',
    );

    expect(textsOf(readerFor(doc).read(doc))).toEqual(["Email address", "Our prices"]);
  });
});

describe("sentences around a date the site keeps up to date", () => {
  test("they_stay_in_one_language_and_the_rest_of_the_page_is_read", () => {
    const doc = htmlDocument(
      '<div><span>opened </span><a href="#1"><relative-time>on Aug 15, 2012</relative-time></a></div><p>The view fails.</p>',
    );

    expect(readerFor(doc).read(doc).map(textOf)).toEqual(["The view fails."]);
  });

  test("a_sentence_already_read_is_given_back_when_a_date_joins_it", () => {
    const doc = htmlDocument('<div id="line"><span>opened by the team</span></div>');
    const reader = readerFor(doc);
    const line = doc.querySelector("#line");
    const [read] = reader.read(doc);

    line?.insertAdjacentHTML("beforeend", "<relative-time>yesterday</relative-time>");
    const steps = line ? [...reader.walkOwnText(line)] : [];

    expect(steps.flatMap((step) => (step.kind === "changed" ? step.ids : []))).toEqual(
      read ? [read.block.id] : [],
    );
  });
});
