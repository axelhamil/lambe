import { describe, expect, test } from "bun:test";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { typeset } from "./caption-typography";

const shown = (text: string, language = "fr"): string =>
  typeset(text, LanguageCode.create(language).getValue()).replaceAll("\u00a0", "~");

describe("typeset", () => {
  test("french_marks_get_a_space_that_never_breaks", () => {
    expect(shown("Quoi ?! Oui! Voilà : 42% ; (vraiment?)")).toBe(
      "Quoi~?! Oui~! Voilà~: 42~%~; (vraiment~?)",
    );
    expect(shown('Il dit "bonjour", « oui » et “non”.')).toBe(
      "Il dit «~bonjour~», «~oui~» et «~non~».",
    );
  });

  test("times_addresses_and_measures_stay_as_written", () => {
    const text = 'À 10:30, https://a.fr/?q=1&b=20%25 et un écran de 27" ou 32"';

    expect(shown(text)).toBe(text);
  });

  test("other_languages_keep_their_own_spacing", () => {
    expect(shown('Really? "Yes": 42%', "en")).toBe('Really? "Yes": 42%');
  });
});
