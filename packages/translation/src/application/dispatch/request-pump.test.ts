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
