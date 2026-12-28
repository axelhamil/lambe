import { afterEach, describe, expect, test } from "bun:test";
import { readSelection } from "./selected-text";

const field = <K extends "input" | "textarea">(
  tag: K,
  value: string,
  attributes: Record<string, string> = {},
): HTMLElementTagNameMap[K] => {
  const created = document.createElement(tag);

  for (const [name, content] of Object.entries(attributes)) created.setAttribute(name, content);

  created.value = value;
  document.body.append(created);
  created.focus();
  created.setSelectionRange(0, 5);

  return created;
};

const select = (node: Node): void => {
  const range = document.createRange();

  range.selectNodeContents(node);
  document.getSelection()?.removeAllRanges();
  document.getSelection()?.addRange(range);
};

const read = () => {
  const { kind, ...rest } = readSelection();

  return "selected" in rest
    ? { kind, text: rest.selected.text, replaceable: rest.selected.replace !== undefined }
    : { kind };
};

afterEach(() => {
  document.getSelection()?.removeAllRanges();
  document.body.replaceChildren();
});

describe("reading what is selected", () => {
  test("text_of_the_page_is_read_and_cannot_be_replaced", () => {
    document.body.innerHTML = "<p>Hello there</p>";
    select(document.body);

    expect(read()).toEqual({ kind: "text", text: "Hello there", replaceable: false });
  });

  test("text_of_a_field_can_be_replaced_unless_the_field_is_locked", () => {
    field("textarea", "Hello there");
    const open = read();
    field("input", "Hello there", { readonly: "" });

    expect({ open, locked: read() }).toEqual({
      open: { kind: "text", text: "Hello", replaceable: true },
      locked: { kind: "text", text: "Hello", replaceable: false },
    });
  });

  test("a_word_selected_while_writing_comes_with_the_text_around_it", () => {
    const around = () => {
      const found = readSelection();

      return found.kind === "text" ? found.selected.around?.() : undefined;
    };

    field("textarea", "Hello there");
    const inField = around();
    document.body.innerHTML = "<div contenteditable=true><p>The <b>bow</b> and arrow</p></div>";
    select(document.querySelector("b") ?? document.body);

    expect({ inField, inEditor: around() }).toEqual({
      inField: "Hello there",
      inEditor: "The bow and arrow",
    });
  });

  test("a_password_is_never_read_even_when_the_site_shows_it", () => {
    field("input", "hunter22", { type: "password" });
    const hidden = read();
    field("input", "hunter22", { type: "text", autocomplete: "current-password" });

    expect([hidden, read()]).toEqual([{ kind: "private" }, { kind: "private" }]);
  });

  test("nothing_selected_reads_as_nothing", () => {
    expect(read()).toEqual({ kind: "nothing" });
  });

  test("a_field_changed_since_is_left_alone", async () => {
    const area = field("textarea", "Hello there");
    const found = readSelection();

    area.value = "Other words";

    expect(found.kind === "text" && (await found.selected.replace?.("Bonjour"))).toBe(false);
    expect(area.value).toBe("Other words");
  });
});
