import { describe, expect, mock, test } from "bun:test";
import type { LeaseTarget, ModelLease } from "@lambe/providers/domain/model-lease/model-lease";
import { memoryOf } from "@lambe/providers/infrastructure/provider-factory";
import { fakeOllama } from "@lambe/providers/infrastructure/testing/fake-ollama";
import { createModelKeeper, type ModelKeeper } from "@lambe/providers/model-keeper.module";
import { fakeRuntimePort } from "@lambe/translation/application/testing/fake-runtime-port";

const MINUTE = 60_000;

const gemma: LeaseTarget = {
  kind: "ollama",
  baseUrl: "http://localhost:11434",
  model: "translategemma:12b",
  timeoutMs: 1000,
};

const qwen: LeaseTarget = { ...gemma, model: "qwen3:8b" };

function setup(pause: () => Promise<void> = async () => undefined) {
  const clock = { now: 1_800_000_000_000 };
  const now = (): number => clock.now;
  const ollama = fakeOllama(now);
  const settings = { target: gemma };
  const debug = mock((_message: string, ..._details: unknown[]) => {});
  let stored: ModelLease[] = [];
  const startWorker = (): ModelKeeper =>
    createModelKeeper({
      leases: {
        load: async () => stored,
        save: async (leases) => {
          stored = leases;
        },
      },
      memoryOf: (target) =>
        memoryOf(target, { fetch: ollama.fetch, origin: "chrome-extension://test", now }),
      currentTarget: async () => settings.target,
      pause,
      now,
      log: { debug },
    });
  const openTab = (keeper: ModelKeeper) => {
    const tab = fakeRuntimePort();

    keeper.followTab(tab.port);

    return tab;
  };
  const translate = (keeper: ModelKeeper, target = gemma): Promise<void> =>
    keeper.runOnModel.execute(target, async () => {
      ollama.running.set(target.model, { contextTokens: 2048, expiresAt: now() + 5 * MINUTE });
      keeper.noteModelUse.execute({ target, contextTokens: 2048, answered: true });
    });

  return { clock, ollama, settings, debug, startWorker, openTab, translate };
}

describe("ModelKeeper", () => {
  test("only_the_last_closed_tab_gives_the_model_one_minute", async () => {
    const { ollama, startWorker, openTab, translate } = setup();
    const keeper = startWorker();
    const first = openTab(keeper);
    const second = openTab(keeper);
    await translate(keeper);

    first.disconnect();
    await keeper.whenIdle();
    const whileOneIsOpen = [...ollama.deadlines];
    second.disconnect();
    await keeper.whenIdle();

    expect(whileOneIsOpen).toEqual([]);
    expect(ollama.deadlines).toEqual(["translategemma:12b 60s"]);
    expect(ollama.state.loads).toBe(0);
  });

  test("a_tab_back_within_the_minute_keeps_the_model_even_after_the_worker_died", async () => {
    const { clock, ollama, startWorker, openTab, translate } = setup();
    const keeper = startWorker();
    const tab = openTab(keeper);
    await translate(keeper);
    tab.disconnect();
    await keeper.whenIdle();

    clock.now += MINUTE / 2;
    const revived = startWorker();
    openTab(revived);
    await revived.whenIdle();

    expect(ollama.deadlines).toEqual(["translategemma:12b 60s", "translategemma:12b 300s"]);
    expect(ollama.state.loads).toBe(0);
  });

  test("a_running_request_holds_the_model_until_it_ends", async () => {
    const { ollama, startWorker, openTab, translate } = setup();
    const keeper = startWorker();
    const tab = openTab(keeper);
    await translate(keeper);
    let finish = (): void => undefined;
    const running = keeper.runOnModel.execute(
      gemma,
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );

    tab.disconnect();
    await keeper.whenIdle();
    const whileRunning = [...ollama.deadlines];
    finish();
    await running;
    await keeper.whenIdle();

    expect(whileRunning).toEqual([]);
    expect(ollama.deadlines).toEqual(["translategemma:12b 60s"]);
  });

  test("a_tab_opened_while_ollama_answers_stops_the_release", async () => {
    const { ollama, startWorker, openTab, translate } = setup();
    const keeper = startWorker();
    const tab = openTab(keeper);
    await translate(keeper);
    ollama.state.onList = () => {
      openTab(keeper);
    };

    tab.disconnect();
    await keeper.whenIdle();

    expect(ollama.deadlines).toEqual([]);
  });

  test.each([
    ["unloaded", undefined],
    ["extended_by_another_program", { contextTokens: 2048, expiresIn: 6 * MINUTE }],
    ["reloaded_with_another_context", { contextTokens: 8192, expiresIn: 4 * MINUTE }],
    ["busy_past_its_deadline", { contextTokens: 2048, expiresIn: -MINUTE }],
  ])("a_model_%s_is_left_alone", async (_case, found) => {
    const { clock, ollama, startWorker, openTab, translate } = setup();
    const keeper = startWorker();
    const tab = openTab(keeper);
    await translate(keeper);
    ollama.running.clear();

    if (found !== undefined)
      ollama.running.set(gemma.model, {
        contextTokens: found.contextTokens,
        expiresAt: clock.now + found.expiresIn,
      });

    tab.disconnect();
    await keeper.whenIdle();

    expect(ollama.deadlines).toEqual([]);
    expect(ollama.state.loads).toBe(0);
  });

  test("changing_the_model_unloads_the_old_one_while_tabs_stay_open", async () => {
    const { ollama, settings, startWorker, openTab, translate } = setup();
    const keeper = startWorker();
    openTab(keeper);
    await translate(keeper);

    settings.target = qwen;
    keeper.reviewModels.execute();
    await translate(keeper, qwen);
    await keeper.whenIdle();

    expect(ollama.deadlines).toEqual(["translategemma:12b 0s"]);
  });

  test("the_old_model_leaves_before_the_new_one_loads", async () => {
    const { ollama, settings, startWorker, openTab, translate } = setup(
      () => new Promise(() => undefined),
    );
    const keeper = startWorker();
    openTab(keeper);
    await translate(keeper);

    settings.target = qwen;
    keeper.reviewModels.execute();
    await keeper.prepareModel.execute(qwen, 2048);

    expect(ollama.deadlines).toEqual(["translategemma:12b 0s", "qwen3:8b 60s"]);
  });

  test("an_old_model_slow_to_leave_does_not_hold_the_new_one", async () => {
    const { ollama, settings, startWorker, openTab, translate } = setup();
    const keeper = startWorker();
    openTab(keeper);
    await translate(keeper);
    ollama.state.release = new Promise(() => undefined);

    settings.target = qwen;
    await keeper.prepareModel.execute(qwen, 2048);

    expect(ollama.deadlines).toEqual(["qwen3:8b 60s"]);
  });

  test("changing_the_model_during_its_last_minute_unloads_it_at_once", async () => {
    const { ollama, settings, startWorker, openTab, translate } = setup();
    const keeper = startWorker();
    const tab = openTab(keeper);
    await translate(keeper);
    tab.disconnect();
    await keeper.whenIdle();

    settings.target = qwen;
    keeper.reviewModels.execute();
    keeper.reviewModels.execute();
    await keeper.whenIdle();

    expect(ollama.deadlines).toEqual(["translategemma:12b 60s", "translategemma:12b 0s"]);
  });

  test("the_old_model_finishes_its_request_before_it_is_unloaded", async () => {
    const { ollama, settings, startWorker, openTab, translate } = setup();
    const keeper = startWorker();
    openTab(keeper);
    await translate(keeper);
    let finish = (): void => undefined;
    const running = keeper.runOnModel.execute(
      gemma,
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );

    settings.target = qwen;
    keeper.reviewModels.execute();
    await keeper.whenIdle();
    const whileRunning = [...ollama.deadlines];
    finish();
    await running;
    await keeper.whenIdle();

    expect(whileRunning).toEqual([]);
    expect(ollama.deadlines).toEqual(["translategemma:12b 0s"]);
  });

  test("reaching_loads_an_absent_model_once_and_for_one_minute_only", async () => {
    const { ollama, startWorker } = setup();
    const keeper = startWorker();

    await Promise.all([
      keeper.prepareModel.execute(gemma, 2048),
      keeper.prepareModel.execute(gemma, 2048),
    ]);
    await keeper.whenIdle();
    await keeper.prepareModel.execute(gemma, 2048);

    expect(ollama.deadlines).toEqual(["translategemma:12b 60s"]);
    expect(ollama.state.loads).toBe(1);
  });

  test("reaching_leaves_a_model_already_loaded_as_it_is", async () => {
    const { clock, ollama, startWorker } = setup();
    ollama.running.set(gemma.model, { contextTokens: 8192, expiresAt: clock.now + 20 * MINUTE });

    await startWorker().prepareModel.execute(gemma, 2048);

    expect(ollama.deadlines).toEqual([]);
    expect(ollama.state.loads).toBe(0);
  });

  test("a_failed_release_is_only_logged", async () => {
    const { ollama, debug, startWorker, openTab, translate } = setup();
    const keeper = startWorker();
    const tab = openTab(keeper);
    await translate(keeper);
    await keeper.whenIdle();
    ollama.state.down = true;

    tab.disconnect();
    await keeper.whenIdle();

    expect(debug).toHaveBeenCalledTimes(1);
  });
});
