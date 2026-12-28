import { describe, expect, test } from "bun:test";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { parseMarkup, toMarkup } from "@lambe/translation/domain/text/markup";
import { mended, type Reading, readAnswer, sentencesToAsk, termsToAsk } from "./sentence-reading";
import type { Terms } from "./settling";

const nodesOf = (markup: string): InlineNode[] => parseMarkup(markup).getValue();

const NO_TERMS: Terms = new Map();

const read = (source: string, answer: string): Reading =>
  readAnswer(nodesOf(source), nodesOf(answer)).getValue();

const toAsk = (reading: Reading, known = NO_TERMS): string[] =>
  sentencesToAsk(reading, known).map(toMarkup);

const SOURCE = "Cairns are old.<x1/> See <g2>the path</g2> here. Dr. A. Reed built <g3>one</g3>.";

describe("readAnswer", () => {
  test("a_note_dropped_at_the_end_of_a_sentence_goes_back_there_and_nothing_is_asked", () => {
    const reading = read(
      "A short one.<x1/> The second sentence is much longer than the first.<x2/>",
      "Une première phrase devenue très longue en français. La seconde.",
    );

    expect(toMarkup(reading.nodes)).toBe(
      "Une première phrase devenue très longue en français.<x1/> La seconde.<x2/>",
    );
    expect([toAsk(reading), termsToAsk(reading, NO_TERMS)]).toEqual([[], []]);
  });

  test("only_the_lost_words_are_asked_then_only_the_broken_sentence", () => {
    const reading = read(
      SOURCE,
      "Les cairns sont vieux. Voir le chemin ici. Dr. A. Reed en a fait <g3>un</g3>.",
    );

    expect(termsToAsk(reading, NO_TERMS)).toEqual(["the path"]);
    expect(toAsk(reading)).toEqual([]);
    expect(toAsk(reading, new Map([["the path", nodesOf("le sentier")]]))).toEqual([
      "See <g2>the path</g2> here.",
    ]);
  });

  test("a_sentence_missing_from_the_answer_is_noticed_even_when_every_tag_is_there", () => {
    expect(toAsk(read("Read <g1>this</g1>. Then rest.", "Lisez <g1>ceci</g1>."))).toEqual([
      "Read <g1>this</g1>.",
      "Then rest.",
    ]);
  });

  test("an_answer_in_a_script_without_spaces_is_read_sentence_by_sentence", () => {
    expect(read("Read <g1>this</g1>. Then rest.", "<g1>これ</g1>を読む。次に休む。").flaws).toBe(0);
  });
});

describe("mended", () => {
  const source = nodesOf("See <g1>the path</g1> here. They vary.");
  const reading = readAnswer(source, nodesOf("Voir le chemin ici. Ils varient.")).getValue();
  const terms: Terms = new Map([["the path", nodesOf("le sentier")]]);
  const [broken = []] = sentencesToAsk(reading, terms);

  const redone = (answer: string): string =>
    toMarkup(
      mended(source, reading, { terms, sentences: new Map([[broken, nodesOf(answer)]]) }).nodes,
    );

  test("a_better_sentence_takes_its_place_with_its_space_and_the_others_do_not_move", () => {
    expect(redone("Voyez <g1>le chemin</g1> ici.")).toBe(
      "Voyez <g1>le chemin</g1> ici. Ils varient.",
    );
  });

  test("a_sentence_that_is_no_better_changes_nothing", () => {
    expect(redone("Regardez ici.")).toBe("Voir le chemin ici. Ils varient.");
  });
});
