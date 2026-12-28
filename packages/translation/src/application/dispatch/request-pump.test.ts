import { describe, expect, test } from "bun:test";
import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import {
  type ProviderError,
  providerError,
  requestCancelled,
} from "../../domain/contract/provider-error";
import { type PumpWork, RequestPump, type RequestScope } from "./request-pump";

interface Call {
  units: string[];
  scope: RequestScope;
  finish: (result: Result<void, ProviderError>) => void;
  fail: (cause: unknown) => void;
}

interface Rest {
  ms: number;
  signal: AbortSignal;
  end: () => void;
}

interface Harness {
  pump: RequestPump<string>;
  calls: Call[];
  pending: string[];
  failures: Option<ProviderError>[];
  leaders: Set<string>;
  rests: Rest[];
}

function harness(options: { capacity?: number; maxConcurrency?: number } = {}): Harness {
  const calls: Call[] = [];
  const pending: string[] = [];
  const failures: Option<ProviderError>[] = [];
  const leaders = new Set<string>();
  const rests: Rest[] = [];
  const take = (free: number): string[][] => {
    const [next] = pending;

    if (next === undefined || !leaders.has(next))
      return pending.splice(0, free).map((unit) => [unit]);

    pending.shift();
    pump.lead();

    return [[next]];
  };
  const done = new Set<AbortSignal>();
  const work: PumpWork<string> = {
    canPump: () => true,
    take,
    run: (units, scope) =>
      new Promise((resolve, reject) => {
        const finish = (result: Result<void, ProviderError>): void => {
          if (result.isSuccess) done.add(scope.signal);

          resolve(result);
        };

        calls.push({ units, scope, finish, fail: reject });
      }),
    leftOut: () => [],
    requeue: (units, scope) => {
      if (scope.signal.aborted || done.has(scope.signal)) return;

      pending.push(...units.filter((unit) => !pump.gaveUpOn(unit)));
    },
    keyOf: (unit) => unit,
    drained: (failure) => {
      failures.push(failure);
    },
  };
  const capacity = options.capacity;
  const pump = new RequestPump(work, {
    capacity: {
      concurrency: () => (capacity === undefined ? Option.none() : Option.some(capacity)),
    },
    maxConcurrency: options.maxConcurrency ?? 2,
    pause: (ms, signal) =>
      new Promise((resolve) => {
        if (ms === 0) return resolve();

        rests.push({ ms, signal, end: resolve });
        signal.addEventListener("abort", () => resolve(), { once: true });
      }),
  });

  return { pump, calls, pending, failures, leaders, rests };
}

const broken = providerError("PROVIDER_BAD_RESPONSE", "HTTP 500.");

const settle = async (): Promise<void> => {
  for (let tick = 0; tick < 10; tick += 1) await Promise.resolve();
};

const callAt = (calls: Call[], index: number): Call => {
  const call = calls[index];

  if (call === undefined) throw new Error(`No call at ${index}.`);

  return call;
};

describe("RequestPump", () => {
  test("opens_capacity_plus_one_lanes", async () => {
    const { pump, calls, pending } = harness({ capacity: 2 });

    pending.push("a", "b", "c", "d", "e");
    pump.schedule();
    await settle();

    expect(calls.map((call) => call.units)).toEqual([["a"], ["b"], ["c"]]);

    callAt(calls, 0).finish(Result.ok());
    await settle();

    expect(calls.map((call) => call.units)).toEqual([["a"], ["b"], ["c"], ["d"]]);
  });

  test("rejected_run_drains_with_provider_unreachable", async () => {
    const { pump, calls, pending, failures, rests } = harness();

    pending.push("a");
    pump.schedule();
    await settle();
    callAt(calls, 0).fail(new Error("port closed"));
    await settle();
    rests[0]?.end();
    await settle();
    callAt(calls, 1).fail(new Error("port closed"));
    await pump.whenIdle();

    expect(failures).toHaveLength(1);
    expect(failures[0]?.unwrap().code).toBe("PROVIDER_UNREACHABLE");
    expect(failures[0]?.unwrap().message).toContain("port closed");
  });

  test("cancel_all_aborts_every_signal_and_ignores_their_results", async () => {
    const { pump, calls, pending, failures } = harness();

    pending.push("a", "b");
    pump.schedule();
    await settle();
    pump.cancelAll();

    expect(calls.every((call) => call.scope.signal.aborted)).toBe(true);
    expect(calls.some((call) => pump.isCurrent(call.scope))).toBe(false);

    callAt(calls, 0).finish(Result.fail(providerError("PROVIDER_FORBIDDEN_ORIGIN", "Refused.")));
    callAt(calls, 1).finish(Result.fail(requestCancelled()));
    await pump.whenIdle();

    expect(failures).toEqual([Option.none()]);
  });

  test("abort_where_aborts_only_matching_requests", async () => {
    const { pump, calls, pending } = harness();

    pending.push("a", "b");
    pump.schedule();
    await settle();
    pump.abortWhere((keys) => keys.includes("b"));

    expect(callAt(calls, 0).scope.signal.aborted).toBe(false);
    expect(callAt(calls, 1).scope.signal.aborted).toBe(true);
    expect(pump.isInFlight("a")).toBe(true);
  });

  test("second_transport_cancel_in_a_row_reports_worker_disconnected", async () => {
    const { pump, calls, pending, failures } = harness();

    pending.push("a");
    pump.schedule();
    await settle();
    callAt(calls, 0).finish(Result.fail(requestCancelled()));
    await settle();

    expect(failures).toEqual([]);

    callAt(calls, 1).finish(Result.fail(requestCancelled()));
    await pump.whenIdle();

    expect(failures).toHaveLength(1);
    expect(failures[0]?.unwrap().message).toContain("disconnected twice in a row");
  });

  test("lead_blocks_other_lanes_until_its_release", async () => {
    const { pump, calls, pending, leaders } = harness({ capacity: 2 });

    leaders.add("a");
    pending.push("a", "b", "c");
    pump.schedule();
    await settle();
    const held = calls.length;
    pump.release(callAt(calls, 0).scope);
    await settle();

    expect(held).toBe(1);
    expect(calls.map((call) => call.units)).toEqual([["a"], ["b"], ["c"]]);
  });

  test("only_the_lead_request_releases_the_lead", async () => {
    const { pump, calls, pending, leaders } = harness({ capacity: 1 });

    pending.push("a", "b");
    pump.schedule();
    await settle();
    leaders.add("c");
    pending.push("c", "d");
    callAt(calls, 0).finish(Result.ok());
    await settle();
    pump.release(callAt(calls, 1).scope);
    callAt(calls, 1).finish(Result.ok());
    await settle();
    const whileLeading = calls.map((call) => call.units);
    callAt(calls, 2).finish(Result.ok());
    await settle();

    expect(whileLeading).toEqual([["a"], ["b"], ["c"]]);
    expect(calls.map((call) => call.units)).toEqual([["a"], ["b"], ["c"], ["d"]]);
  });

  test("failure_before_cancel_all_does_not_stop_the_next_epoch", async () => {
    const { pump, calls, pending, failures } = harness({ capacity: 1 });

    pending.push("a", "b");
    pump.schedule();
    await settle();
    callAt(calls, 0).finish(Result.fail(providerError("PROVIDER_FORBIDDEN_ORIGIN", "Refused.")));
    await settle();
    pump.cancelAll();
    pending.push("c");
    pump.schedule();
    await settle();
    callAt(calls, 1).finish(Result.fail(requestCancelled()));
    await settle();
    callAt(calls, 2).finish(Result.ok());
    callAt(calls, 3).finish(Result.ok());
    await pump.whenIdle();

    expect(calls.map((call) => call.units)).toEqual([["a"], ["b"], ["a"], ["c"]]);
    expect(failures).toEqual([Option.none()]);
  });

  test("failed_request_rests_then_goes_again_while_the_others_continue", async () => {
    const { pump, calls, pending, rests, failures } = harness({ capacity: 1 });

    pending.push("a", "b", "c");
    pump.schedule();
    await settle();
    callAt(calls, 0).finish(Result.fail(broken));
    callAt(calls, 1).finish(Result.ok());
    await settle();
    const whileResting = calls.map((call) => call.units);
    rests[0]?.end();
    await settle();
    callAt(calls, 2).finish(Result.ok());
    callAt(calls, 3).finish(Result.ok());
    await pump.whenIdle();

    expect(whileResting).toEqual([["a"], ["b"], ["c"]]);
    expect(rests.map((rest) => rest.ms)).toEqual([1000]);
    expect(callAt(calls, 3).units).toEqual(["a"]);
    expect(failures).toEqual([Option.none()]);
  });

  test("third_failure_in_a_row_stops_and_ends_the_rests", async () => {
    const { pump, calls, pending, rests, failures } = harness({ capacity: 1 });

    pending.push("a", "b", "c", "d");
    pump.schedule();
    await settle();
    callAt(calls, 0).finish(Result.fail(broken));
    await settle();
    rests[0]?.end();
    await settle();
    callAt(calls, 2).finish(Result.fail(broken));
    await settle();
    rests[1]?.end();
    await settle();
    callAt(calls, 1).finish(Result.fail(broken));
    await settle();
    callAt(calls, 3).finish(Result.fail(broken));
    await pump.whenIdle();

    expect(rests.map((rest) => rest.ms)).toEqual([1000, 2000, 2000]);
    expect(rests[2]?.signal.aborted).toBe(true);
    expect(failures).toEqual([Option.some(broken)]);
    expect(calls).toHaveLength(4);
  });

  test("requests_cut_by_the_same_incident_count_as_one_failure", async () => {
    const { pump, calls, pending, rests, failures } = harness({ capacity: 3 });

    pending.push("a", "b", "c", "d");
    pump.schedule();
    await settle();
    for (const call of [...calls]) call.finish(Result.fail(broken));
    await settle();
    for (const rest of [...rests]) rest.end();
    await settle();
    for (const call of calls.slice(4)) call.finish(Result.ok());
    await pump.whenIdle();

    expect(calls).toHaveLength(8);
    expect(failures).toEqual([Option.none()]);
  });

  test("requests_abandoned_during_one_incident_count_as_one_failure", async () => {
    const { pump, calls, pending, rests, failures } = harness({ capacity: 1 });

    for (const unit of ["a", "b", "c"]) {
      pending.push(unit);
      pump.schedule();
      await settle();
      calls.at(-1)?.finish(Result.fail(broken));
      await settle();
      pump.abortWhere((keys) => keys.includes(unit));
      await pump.whenIdle();
    }

    rests[0]?.end();
    await settle();
    pending.push("d");
    pump.schedule();
    await settle();
    calls.at(-1)?.finish(Result.fail(broken));
    await settle();

    expect(failures).toEqual([Option.none(), Option.none(), Option.none()]);
    expect(rests.map((rest) => rest.ms)).toEqual([1000, 1000, 1000, 2000]);
  });

  test("rate_limit_waits_the_advised_delay_and_never_gives_up_on_the_batch", async () => {
    const { pump, calls, pending, rests } = harness();
    const limited = providerError("PROVIDER_RATE_LIMITED", "Slow down.", { retryAfterMs: "5000" });

    pending.push("a");
    pump.schedule();
    await settle();
    callAt(calls, 0).finish(Result.fail(limited));
    await settle();
    rests[0]?.end();
    await settle();
    callAt(calls, 1).finish(Result.fail(limited));
    await settle();
    rests[1]?.end();
    await settle();
    callAt(calls, 2).finish(Result.ok());
    await pump.whenIdle();

    expect(rests.map((rest) => rest.ms)).toEqual([5000, 5000]);
  });

  test("cancel_during_a_rest_ends_it_and_forgets_the_failure", async () => {
    const { pump, calls, pending, rests, failures } = harness();

    pending.push("a");
    pump.schedule();
    await settle();
    callAt(calls, 0).finish(Result.fail(broken));
    await settle();
    pump.cancelAll();
    await pump.whenIdle();

    expect(rests[0]?.signal.aborted).toBe(true);
    expect(failures).toEqual([Option.none()]);
    expect(calls).toHaveLength(1);
  });

  test("aborted_requests_never_count_as_failures", async () => {
    const { pump, calls, pending, rests, failures } = harness();

    for (const unit of ["a", "b", "c", "d"]) {
      pending.push(unit);
      pump.schedule();
      await settle();
      pump.abortWhere((keys) => keys.includes(unit));
      calls.at(-1)?.finish(Result.fail(unit === "d" ? broken : requestCancelled()));
      await pump.whenIdle();
    }

    expect(rests).toEqual([]);
    expect(failures.every((failure) => failure.isNone())).toBe(true);
    expect(pump.gaveUpOn("d")).toBe(false);
  });
});
