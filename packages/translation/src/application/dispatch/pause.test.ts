import { expect, spyOn, test } from "bun:test";
import { timerPause } from "./pause";

test("abort_ends_the_pause_and_clears_its_timer", async () => {
  const cleared = spyOn(globalThis, "clearTimeout");
  const controller = new AbortController();

  const pause = timerPause(60_000, controller.signal);
  controller.abort();
  await pause;

  expect(cleared).toHaveBeenCalledTimes(1);
  cleared.mockRestore();
});
