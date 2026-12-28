import { describe, expect, test } from "bun:test";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { canCheckMeaning, isBetterShort } from "./caption-shortening";

const language = (code: string): LanguageCode => LanguageCode.create(code).getValue();

const french = language("fr");

const long = {
  source: "You only need a wet stone, a towel, and about ten quiet minutes.",
  text: "Vous n'avez besoin que d'une pierre, d'une serviette et d'environ dix minutes de calme.",
  maxLength: 70,
};

describe("isBetterShort", () => {
  test("a_shorter_text_with_the_same_facts_is_kept", () => {
    expect(
      isBetterShort("Il ne faut qu'une pierre, une serviette et 10 minutes.", long, french),
    ).toBe(true);
    expect(isBetterShort("Il faut une pierre, une serviette et dix minutes.", long, french)).toBe(
      true,
    );
  });

  test("a_text_hardly_shorter_and_still_too_long_is_refused", () => {
    const text = "Vous n'avez besoin que d'une pierre, d'une serviette et de dix minutes de calme.";

    expect(isBetterShort(text, long, french)).toBe(false);
  });

  test("a_lost_or_changed_number_is_refused", () => {
    expect(isBetterShort("Il ne faut qu'une pierre et une serviette.", long, french)).toBe(false);
    expect(
      isBetterShort("Il ne faut qu'une pierre, une serviette et 20 minutes.", long, french),
    ).toBe(false);
  });

  test("a_lost_or_added_negation_is_refused", () => {
    const stone = {
      source: "First, soak the stone until the bubbles stop.",
      text: "Commencez par immerger la pierre jusqu'à ce que les bulles cessent.",
      maxLength: 48,
    };

    const unknown = {
      source: "The second is that we have no idea what is going to happen.",
      text: "Le deuxième point est que nous ne savons pas du tout ce qui va arriver.",
      maxLength: 60,
    };

    expect(isBetterShort("Ensuite, nous savons ce qui va arriver.", unknown, french)).toBe(false);
    expect(isBetterShort("Immergez la pierre, sans bulles.", stone, french)).toBe(false);
  });

  test("a_lost_name_is_refused_even_at_the_start_of_the_sentence", () => {
    const names = {
      source: "Amiens is where I met Florian for the very first time.",
      text: "Amiens est l'endroit où j'ai rencontré Florian pour la toute première fois.",
      maxLength: 45,
    };

    expect(isBetterShort("J'ai rencontré Florian à Amiens.", names, french)).toBe(true);
    expect(isBetterShort("Je l'ai rencontré à Amiens.", names, french)).toBe(false);
    expect(isBetterShort("J'ai rencontré Florian là-bas.", names, french)).toBe(false);
  });

  test("the_text_of_another_line_or_a_gutted_one_is_refused", () => {
    const today = {
      source: "Today we are going to sharpen an old kitchen knife.",
      text: "Aujourd'hui, nous allons aiguiser un vieux couteau de cuisine.",
      maxLength: 60,
    };

    expect(isBetterShort("Aujourd'hui, on aiguise un vieux couteau.", today, french)).toBe(true);
    expect(isBetterShort("Pourquoi est-ce si important pour elles ?", today, french)).toBe(false);
    expect(isBetterShort("Aiguiser.", today, french)).toBe(false);
  });
});

test("meaning_is_checked_only_in_languages_with_known_words", () => {
  expect(canCheckMeaning(language("en-US"))).toBe(true);
  expect(canCheckMeaning(language("ja"))).toBe(false);
});
