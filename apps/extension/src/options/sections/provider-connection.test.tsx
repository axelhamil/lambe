import { afterEach, describe, expect, test } from "bun:test";
import { providerError } from "@lambe/translation/domain/provider/provider-error";
import { renderWithSettings } from "../testing/render";
import { Connection } from "./provider-connection";
import type { ConnectionView } from "./provider-model";

let cleanup = async (): Promise<void> => {};

afterEach(() => cleanup());

async function shownFor(view: ConnectionView | undefined, installed: boolean, testing = false) {
  const { container, unmount } = await renderWithSettings(
    <Connection
      view={view}
      kind="ollama"
      installed={installed}
      testing={testing}
      onTest={() => {}}
    />,
  );
  cleanup = unmount;

  return {
    dot: container.querySelector("[data-status]")?.getAttribute("data-status"),
    commands: [...container.querySelectorAll("input")].map((input) => input.value),
  };
}

const ok = (models: string[]): ConnectionView => ({ kind: "ok", models, modelInstalled: true });

const UNREACHABLE: ConnectionView = {
  kind: "error",
  error: providerError("PROVIDER_UNREACHABLE", "Connection refused."),
  fix: [],
};

describe("connection", () => {
  test("the_dot_is_whole_only_when_the_chosen_model_is_installed", async () => {
    expect((await shownFor(undefined, false)).dot).toBe("rest");
    expect((await shownFor(ok(["gemma"]), true)).dot).toBe("on");
    expect((await shownFor(ok(["gemma"]), false)).dot).toBe("partial");
    expect((await shownFor(ok([]), false)).dot).toBe("partial");
  });

  test("a_stopped_server_shows_the_command_that_starts_it", async () => {
    const shown = await shownFor(UNREACHABLE, false);

    expect(shown).toEqual({ dot: "error", commands: ["ollama serve"] });
  });

  test("a_new_test_hides_the_previous_failure", async () => {
    const shown = await shownFor(UNREACHABLE, false, true);

    expect(shown).toEqual({ dot: "busy", commands: [] });
  });
});
