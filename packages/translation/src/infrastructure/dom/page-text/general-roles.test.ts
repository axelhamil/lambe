import { describe, expect, spyOn, test } from "bun:test";
import { PageRoles } from "./page-roles";

const STORY =
  "<p>The river rose all night, and the people of the lower town carried their books upstairs.</p>" +
  "<p>In the morning the bridge was gone, but the bakery had opened at its usual hour.</p>";

const documentOf = (body: string): Document =>
  new DOMParser().parseFromString(`<html><body>${body}</body></html>`, "text/html");

function rolesOf(doc: Document): (selector: string) => string {
  const roles = new PageRoles(doc, () => "https://news.example/story");

  roles.learn(doc);

  return (selector) => {
    const text = doc.querySelector(selector)?.firstChild;

    if (!(text instanceof Text)) throw new Error(`No text in ${selector}.`);

    return roles.roleOf([text]);
  };
}

describe("main text of a page without a rule", () => {
  test("articles_that_hold_the_text_come_before_the_rest_of_main", () => {
    const roleIn = rolesOf(
      documentOf(`<main><div id="crumb">Updated today</div><article>${STORY}</article></main>`),
    );

    expect([roleIn("article p"), roleIn("#crumb")]).toEqual(["main", "side"]);
  });

  test("the_paragraph_that_introduces_an_article_is_main_text", () => {
    const roleIn = rolesOf(
      documentOf(`<main><p id="lead">What the flood changed</p><article>${STORY}</article></main>`),
    );

    expect(roleIn("#lead")).toBe("main");
  });

  test("small_cards_do_not_take_the_place_of_the_text_of_main", () => {
    const roleIn = rolesOf(
      documentOf(`<main>${STORY}<article><p id="card">Read next</p></article></main>`),
    );

    expect(roleIn("p")).toBe("main");
  });

  test("without_landmarks_the_element_that_holds_most_of_the_text_is_the_main_one", () => {
    const roleIn = rolesOf(
      documentOf(
        `<h1>High water</h1><div class="page"><div id="promo">Get our weekly letter</div><div id="story">${STORY}</div></div>`,
      ),
    );

    expect([roleIn("h1"), roleIn("#story p"), roleIn("#promo")]).toEqual(["main", "main", "side"]);
  });

  test("without_main_small_cards_do_not_hide_the_text_of_the_page", () => {
    const roleIn = rolesOf(
      documentOf(`<div id="story">${STORY}</div><article><p id="card">Read next</p></article>`),
    );

    expect(roleIn("#story p")).toBe("main");
  });

  test("text_of_a_component_inside_main_is_main_text", () => {
    const doc = documentOf(`<main><story-view></story-view></main>`);
    const shadow = doc.querySelector("story-view")?.attachShadow({ mode: "open" });
    const paragraph = doc.createElement("p");
    const text = doc.createTextNode("The river rose all night.");

    paragraph.append(text);
    shadow?.append(paragraph);
    const roles = new PageRoles(doc, () => "https://news.example/story");
    roles.learn(doc);

    expect(roles.roleOf([text])).toBe("main");
  });

  test("a_page_with_too_little_text_to_tell_is_all_main_text", () => {
    const roleIn = rolesOf(documentOf('<div id="a">Loading the page</div>'));

    expect(roleIn("#a")).toBe("main");
  });

  test("main_text_that_arrives_after_the_page_is_recognised", () => {
    const doc = documentOf('<div id="shell">Loading the page</div>');
    const roles = new PageRoles(doc, () => "https://news.example/story");
    const late = doc.createElement("main");

    roles.learn(doc);
    late.innerHTML = STORY;
    doc.body.append(late);
    roles.learn(late);

    expect(
      roles.roleOf(
        [...(late.firstElementChild?.childNodes ?? [])].filter((node) => node instanceof Text),
      ),
    ).toBe("main");
    expect(
      roles.roleOf(
        [...(doc.querySelector("#shell")?.childNodes ?? [])].filter((node) => node instanceof Text),
      ),
    ).toBe("side");
  });

  test("a_feed_that_grows_article_by_article_does_not_read_the_whole_page_each_time", () => {
    const doc = documentOf(`<div id="story">${STORY}</div><div id="feed"></div>`);
    const roles = new PageRoles(doc, () => "https://news.example/story");

    roles.learn(doc);
    const wholePage = spyOn(doc, "createTreeWalker");

    for (let index = 0; index < 100; index += 1) {
      const card = doc.createElement("article");

      card.textContent = `Card ${index}`;
      doc.querySelector("#feed")?.append(card);
      roles.learn(card);
    }

    expect(wholePage.mock.calls.length).toBeLessThanOrEqual(8);
  });

  test("articles_that_arrive_one_by_one_end_up_holding_the_text", () => {
    const doc = documentOf('<div id="crumb">Updated today</div>');
    const roles = new PageRoles(doc, () => "https://news.example/story");

    roles.learn(doc);

    for (let index = 0; index < 4; index += 1) {
      const article = doc.createElement("article");

      article.innerHTML = STORY;
      doc.body.append(article);
      roles.learn(article);
    }
    const crumb = doc.querySelector("#crumb")?.firstChild;

    expect(crumb instanceof Text && roles.roleOf([crumb])).toBe("side");
  });
});
