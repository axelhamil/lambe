import { afterEach, describe, expect, test } from "bun:test";
import { act } from "react";
import { t } from "../../i18n/t";
import { buttonNamed, renderWithSettings } from "../testing/render";
import { GlossaryGroup } from "./glossary-group";

let cleanup = async (): Promise<void> => {};

afterEach(() => cleanup());

async function type(container: HTMLElement, id: string, value: string): Promise<void> {
  const input = container.querySelector<HTMLInputElement>(`#${id}`);

  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input?.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const click = (button: HTMLElement | null | undefined): Promise<void> =>
  act(async () => {
    button?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

describe("glossary group", () => {
  test("adds_a_term_for_a_site_then_removes_it", async () => {
    const { container, store, unmount } = await renderWithSettings(<GlossaryGroup />);
    const saved = async () => (await store.load()).settings.glossary;
    cleanup = unmount;

    await type(container, "glossary-term", " fork ");
    await type(container, "glossary-site", "not a site");
    await click(buttonNamed(container, t("options.translation.glossary.add")));

    expect(await saved()).toEqual([]);
    expect(container.textContent).toContain(t("options.sites.addInvalid"));

    await type(container, "glossary-site", "https://github.com/lambe");
    await click(buttonNamed(container, t("options.translation.glossary.add")));

    expect(await saved()).toEqual([{ term: "fork", translation: "", site: "github.com" }]);

    await click(container.querySelector<HTMLElement>("[data-remove]"));

    expect(await saved()).toEqual([]);
  });
});
