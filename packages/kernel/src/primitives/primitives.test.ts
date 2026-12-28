import { expect, test } from "bun:test";
import { Option } from "./option";
import { Result } from "./result";

test("only_null_and_undefined_become_nothing", () => {
  expect(Option.fromNullable<string>(null).isNone()).toBe(true);
  expect(Option.fromNullable<string>(undefined).isNone()).toBe(true);
  expect(Option.fromNullable(0).unwrap()).toBe(0);
  expect(Option.fromNullable("").unwrap()).toBe("");
});

test("nothing_turned_into_a_result_is_the_given_failure", () => {
  expect(Option.none<number>().toResult("MISSING").getError()).toBe("MISSING");
  expect(Option.some(1).toResult("MISSING").getValue()).toBe(1);
});

test("reading_what_is_not_there_throws", () => {
  expect(() => Option.none().unwrap()).toThrow();
  expect(() => Result.fail("BOOM").getValue()).toThrow();
  expect(() => Result.ok(1).getError()).toThrow();
});
