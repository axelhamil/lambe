import { describe, expect, test } from "bun:test";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { parseMarkup, toMarkup } from "@lambe/translation/domain/text/markup";
import { settleAgainstSource } from "./structure-check";

const nodesOf = (markup: string): InlineNode[] => parseMarkup(markup).getValue();

const settled = (
  from: string,
  answer: string,
  terms: Record<string, string> = {},
): { markup: string; flaws: number; lostTerms: string[] } => {
  const known = new Map(Object.entries(terms).map(([term, text]) => [term, nodesOf(text)]));
  const { nodes, flaws, lostTerms } = settleAgainstSource(
    nodesOf(from),
    nodesOf(answer),
    known,
  ).getValue();

  return { markup: toMarkup(nodes), flaws, lostTerms };
};

const RUN = "Run <x1/> or <g1>read <x2/></g1>";

describe("settleAgainstSource", () => {
  test("accepts_reordered_words_and_changed_text_inside_groups", () => {
    const answer = "<g1>consultez la page <x2/> ici</g1> ou lancez <x1/>";

    expect(settled(RUN, answer)).toEqual({ markup: answer, flaws: 0, lostTerms: [] });
  });

  test("a_dropped_atom_between_words_is_put_back_apart_from_them_and_counted_as_a_flaw", () => {
    expect(settled(RUN, "Lance ou <g1>lis <x2/></g1>")).toMatchObject({
      markup: "Lance <x1/> ou <g1>lis <x2/></g1>",
      flaws: 1,
    });
  });

  test.each([
    ["<x1/>First words here.", "Premiers mots ici.", "<x1/>Premiers mots ici."],
    [
      "First sentence here.<x1/> Second sentence here.",
      "Première phrase ici. Deuxième phrase ici.",
      "Première phrase ici.<x1/> Deuxième phrase ici.",
    ],
    ["Last words here.<x1/>", "Derniers mots ici.", "Derniers mots ici.<x1/>"],
    [
      "<g1>Read the guide<x1/></g1> today.",
      "<g1>Lisez le guide</g1> aujourd'hui.",
      "<g1>Lisez le guide<x1/></g1> aujourd'hui.",
    ],
    ["前半の文章<x1/>後半の文章", "前半の文後半の文", "前半の文<x1/>後半の文"],
    ["Donau<x1/>dampfschiff", "Donaudampfschiff", "Donau<x1/>dampfschiff"],
  ])("reinserts_a_dropped_atom_at_its_relative_source_position %#", (from, answer, expected) => {
    expect(settled(from, answer)).toMatchObject({ markup: expected, flaws: 0 });
  });

  test.each([
    [
      "Los Angeles (<g3>L.A.</g3>)<x4/> is the largest city.",
      "Los Angeles (<g3>L.A.</g3>) est la plus grande ville de l'État.",
      "Los Angeles (<g3>L.A.</g3>)<x4/> est la plus grande ville de l'État.",
    ],
    [
      "See <g1>the guide</g1><x1/> for more details about it.",
      "Voir <g1>le guide</g1> pour plus de détails sur ce sujet très vaste.",
      "Voir <g1>le guide</g1><x1/> pour plus de détails sur ce sujet très vaste.",
    ],
    [
      "Los Angeles (<g3>L.A.</g3>)<x4/> is the most populous city in California.",
      "Los Angeles, <g3>L.A.</g3>, est la ville la plus peuplée de Californie.",
      "Los Angeles, <g3>L.A.</g3><x4/>, est la ville la plus peuplée de Californie.",
    ],
  ])("reinserts_a_dropped_atom_after_the_group_it_follows %#", (from, answer, expected) => {
    expect(settled(from, answer)).toMatchObject({ markup: expected, flaws: 0 });
  });

  test("a_note_dropped_after_a_comma_goes_back_after_the_comma", () => {
    expect(
      settled(
        "After a long siege in 626,<x1/> he won.",
        "Après un siège qui fut très long, en 626, il gagna la bataille.",
      ).markup,
    ).toBe("Après un siège qui fut très long, en 626,<x1/> il gagna la bataille.");
  });

  test.each([
    ["moved_out_of_its_group", RUN, "Lance <x1/> ou <g1>lis</g1> <x2/>", 1],
    ["written_twice", "Run <x1/> now", "Lance <x1/> <x1/> maintenant", 1],
    ["invented", "Run it now", "Lance <x9/> cela", 1],
  ])("an_atom_%s_is_a_flaw_and_every_atom_of_the_source_stays", (_, from, answer, flaws) => {
    const result = settled(from, answer);

    expect(result.flaws).toBeGreaterThanOrEqual(flaws);
    expect(result.markup.match(/<x\d+\/>/g) ?? []).toEqual(from.match(/<x\d+\/>/g) ?? []);
    expect(result.markup).not.toContain("  ");
  });

  test("a_link_around_code_comes_back_when_only_the_code_was_kept", () => {
    expect(settled("Call <g1><x2/></g1> first", "Appelez <x2/> d'abord")).toMatchObject({
      markup: "Appelez <g1><x2/></g1> d'abord",
      flaws: 0,
    });
  });

  test("code_nested_in_two_lost_groups_never_disappears", () => {
    const { markup, flaws } = settled(
      "See <g1>the <g2>guide <x3/></g2></g1> now",
      "Voir le guide maintenant",
    );

    expect(markup).toContain("<g1><g2><x3/></g2></g1>");
    expect(flaws).toBeGreaterThan(0);
  });

  test("a_lost_link_is_put_back_on_a_name_written_the_same_way", () => {
    expect(settled("In <g1>Bari</g1>, in 1071.", "À Bari, en 1071.")).toMatchObject({
      markup: "À <g1>Bari</g1>, en 1071.",
      flaws: 0,
    });
  });

  test("a_lost_link_is_put_back_on_its_translated_words", () => {
    const from = "The <g1>Jewish customs</g1> of the <g2>emperor</g2>.";
    const answer = "Les coutumes juives de l’empereur.";

    expect(settled(from, answer).lostTerms).toEqual(["Jewish customs", "emperor"]);
    expect(
      settled(from, answer, { "Jewish customs": "Coutume juive.", emperor: "L'empereur" }),
    ).toEqual({
      markup: "Les <g1>coutumes juives</g1> de <g2>l’empereur</g2>.",
      flaws: 0,
      lostTerms: [],
    });
  });

  test("a_link_is_never_guessed_between_two_places", () => {
    const answer = "Le pont est un pont.";

    expect(settled("The <g1>bridge</g1> is one.", answer, { bridge: "pont" })).toMatchObject({
      markup: answer,
      flaws: 1,
    });
  });

  test("the_same_link_lost_twice_is_put_back_in_order", () => {
    expect(
      settled("<g1>Irish</g1> and <g2>Irish</g2>.", "L'irlandais et l'irlandais.", {
        Irish: "irlandais",
      }).markup,
    ).toBe("L'<g1>irlandais</g1> et l'<g2>irlandais</g2>.");
  });

  test("links_written_on_the_words_of_their_neighbours_are_given_back", () => {
    expect(
      settled(
        "<g1>Attila</g1>'s <g2>Huns</g2> in the <g3>Balkans</g3>.",
        "Les <g1>Huns</g1> d'Attila dans les <g3>Balkans</g3>.",
      ),
    ).toMatchObject({
      markup: "Les <g2>Huns</g2> d'<g1>Attila</g1> dans les <g3>Balkans</g3>.",
      flaws: 0,
    });
  });

  test("a_dropped_bracketed_note_comes_back_at_the_end", () => {
    expect(
      settled(
        "They honour the dead.<g1>[<g2>citation needed</g2>]</g1>",
        "Ils honorent les morts.",
        {
          "[<g2>citation needed</g2>]": "[<g2>source requise</g2>]",
        },
      ).markup,
    ).toBe("Ils honorent les morts.<g1>[<g2>source requise</g2>]</g1>");
  });

  test("drops_an_invented_leading_atom_from_a_plain_text_segment", () => {
    expect(settled("Merge and close", "<x4/> Fusionner et fermer")).toMatchObject({
      markup: "Fusionner et fermer",
      flaws: 0,
    });
  });

  test("a_group_moved_into_another_group_is_unwrapped", () => {
    expect(
      settled("<g1>a</g1> <g2>b</g2> <g3>c</g3>", "<g1>a <g2>b</g2></g1> <g3>c</g3>"),
    ).toMatchObject({ markup: "<g1>a b</g1> <g3>c</g3>", flaws: 1 });
  });

  test("an_answer_without_text_is_refused", () => {
    expect(
      settleAgainstSource(nodesOf("Read <g1>this</g1>"), nodesOf("<g1></g1>")).getError().code,
    ).toBe("TRANSLATION_EMPTY");
  });
});
