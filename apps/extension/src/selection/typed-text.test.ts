import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readSelection } from "./selected-text";
import { rememberHiddenFields } from "./sensitive-field";
import { readTyped } from "./typed-text";

const show = (html: string): HTMLElement => {
  document.body.innerHTML = html;
  const shown = document.body.firstElementChild;

  if (!(shown instanceof HTMLElement)) throw new Error("Nothing to type in.");

  shown.focus();

  return shown;
};

const area = (attributes = "", text = "Merci beaucoup"): HTMLTextAreaElement => {
  const shown = show(`<textarea ${attributes}>${text}</textarea>`);

  if (!(shown instanceof HTMLTextAreaElement)) throw new Error("Not a text area.");

  shown.setSelectionRange(5, 5);

  return shown;
};

const writeInField = (_: string, __: boolean, text: string): boolean => {
  const field = document.activeElement;

  if (!(field instanceof HTMLTextAreaElement)) return false;

  field.setRangeText(text, field.selectionStart, field.selectionEnd, "end");

  return true;
};

beforeEach(() => {
  Object.assign(document, { execCommand: writeInField });
});

afterEach(() => {
  Reflect.deleteProperty(document, "execCommand");
  document.body.replaceChildren();
});

describe("reading and writing a whole field", () => {
  test("a_caret_in_a_field_reads_it_all_and_writes_over_it", async () => {
    const field = area();
    const typed = readTyped();

    expect(typed?.text).toBe("Merci beaucoup");
    expect(await typed?.replace?.("Thanks a lot")).toBe(true);
    expect(field.value).toBe("Thanks a lot");
  });

  test("what_was_typed_meanwhile_is_never_written_over", async () => {
    const field = area();
    const typed = readTyped();

    field.value += " Alice";

    expect(await typed?.replace?.("Thanks a lot")).toBe(false);
    expect(field.value).toBe("Merci beaucoup Alice");
  });

  test("a_translation_longer_than_the_field_allows_is_not_cut", async () => {
    const field = area("maxlength=16");

    expect(await readTyped()?.replace?.("Thanks a lot to all")).toBe(false);
    expect(field.value).toBe("Merci beaucoup");
  });

  test.each([
    "type=password",
    "autocomplete=new-password",
    "autocomplete='billing cc-number'",
    "autocomplete=one-time-code",
    "name=cardNumber",
    "id=cvc",
    "aria-label='Mot de passe'",
    "name=securityCode",
    "name=pass",
    "id=user_pass",
    "name=csc",
    "placeholder='Code de sécurité'",
  ])("a_secret_is_never_read: %s", (attributes) => {
    show(`<input ${attributes} value="4242 4242">`);

    expect(readTyped()).toBeUndefined();
    expect(readSelection()).toEqual({ kind: "private" });
  });

  test("a_field_with_a_telling_label_only_is_never_read", () => {
    show("<label>Cryptogramme <input value='4242'></label>");
    document.querySelector("input")?.focus();

    expect(readTyped()).toBeUndefined();
  });

  test("a_password_the_site_shows_is_still_a_password", () => {
    const listening = new AbortController();

    rememberHiddenFields(listening.signal);
    const field = show("<input type=password name=field1 value='hunter22 hunter22'>");
    field.setAttribute("type", "text");

    expect(readTyped()).toBeUndefined();
    listening.abort();
  });

  test.each([
    "name=passage",
    "id=compass-notes",
    "aria-label='Texte de la carte de visite'",
    "placeholder='Never write your password here'",
  ])("an_ordinary_comment_is_read: %s", (attributes) => {
    area(attributes);

    expect(readTyped()?.text).toBe("Merci beaucoup");
  });

  test("a_label_around_a_comment_is_read_without_the_comment", () => {
    show("<label>Comment <textarea>My password is lost</textarea></label>");
    document.querySelector("textarea")?.focus();

    expect(readTyped()?.text).toBe("My password is lost");
  });

  test.each(["type=email", "type=url", "type=tel", "type=number"])(
    "a_field_that_holds_no_prose_is_left_alone: %s",
    (attributes) => {
      show(`<input ${attributes} value="12">`);

      expect(readTyped()).toBeUndefined();
    },
  );

  test("an_editor_gives_one_line_per_paragraph_and_keeps_the_empty_ones", () => {
    show("<div contenteditable=true tabindex=0><p>Un</p><p><br></p><p>Deux<br>Trois<br></p></div>");

    expect(readTyped()?.text).toBe("Un\n\nDeux\nTrois");
  });

  test("an_editor_without_formatting_is_written_over", async () => {
    const editor = show("<div contenteditable=true tabindex=0><p>Merci beaucoup</p></div>");

    Object.assign(document, {
      execCommand: (_: string, __: boolean, text: string) => {
        const selection = document.getSelection();

        if (selection?.toString() !== "Merci beaucoup") return false;

        editor.innerHTML = `<p>${text}</p>`;

        return true;
      },
    });

    expect(await readTyped()?.replace?.("Thanks a lot")).toBe(true);
    expect(editor.textContent).toBe("Thanks a lot");
  });

  test.each([
    ["<p>Un <a href='https://a.dev/x'>lien</a></p>", false],
    ["<p>Un <span contenteditable=false>@Alice</span></p>", false],
    ["<p>Un <strong>mot</strong></p>", false],
    ["<p>Un <a href='https://a.dev/x'>https://a.dev/x</a></p>", true],
    ["<p>Un <span>mot</span></p>", true],
  ])("an_editor_is_replaced_only_when_nothing_would_be_lost: %s", (content, replaceable) => {
    show(`<div contenteditable=true tabindex=0>${content}</div>`);

    expect(readTyped()?.replace !== undefined).toBe(replaceable);
  });
});
