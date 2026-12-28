import { describe, expect, test } from "bun:test";
import { parseMarkup, toMarkup } from "@lambe/translation/domain/text/markup";
import { parseTolerant } from "@lambe/translation/domain/text/tolerant-markup";
import { withKnownTags, withoutStrayMarks } from "./stray-marks";

const nodesOf = (markup: string) => parseMarkup(markup).getValue();

const shown = (source: string, answer: string): string =>
  toMarkup(withoutStrayMarks(nodesOf(source), parseTolerant(answer)));

describe("stray marks", () => {
  test("decodes_the_letters_the_model_wrote_as_entities", () => {
    expect(
      shown("Its <g1>age</g1> &amp; name", "L'historicit&eacute; <g1>&laquo;</g1> &amp; nom"),
    ).toBe("L'historicité <g1>«</g1> &amp; nom");
  });

  test("drops_a_broken_tag", () => {
    expect(shown("The old town", "La vieille <&g4>ville")).toBe("La vieille ville");
  });

  test("keeps_the_marks_the_source_talks_about", () => {
    const source = "Write &amp;eacute; or &lt;g4&gt; here";

    expect(shown(source, "Écrivez &amp;eacute; ou &lt;g4&gt; ici")).toBe(
      "Écrivez &amp;eacute; ou &lt;g4&gt; ici",
    );
  });

  test("a_repaired_term_brings_no_tag_of_its_own", () => {
    const written = nodesOf("<x1/>demande <g2>de tirage</g2>");

    expect(toMarkup(withKnownTags(nodesOf("pull request"), written))).toBe("demande de tirage");
  });
});
