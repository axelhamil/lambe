import { describe, expect, test } from "bun:test";
import { isOverlong } from "./overlong";

describe("isOverlong", () => {
  test.each([
    ["FAQ", "Foire aux questions"],
    ["PR", "Demande de fusion (pull request)"],
    ["設定", "Paramètres de configuration"],
    [
      "Ask HN: Any way we could have an additional frontpage?",
      "Demande à la communauté HN : Existe-t-il un moyen d'avoir une page d'accueil supplémentaire ?",
    ],
  ])("%s_may_become_longer", (source, written) => {
    expect(isOverlong(source, written)).toBe(false);
  });

  test("a_title_followed_by_another_sentence_is_overlong", () => {
    const written = "Constructeur : Vous pouvez créer un nouvel objet en utilisant le constructeur";

    expect(isOverlong("Constructor", written)).toBe(true);
  });
});
