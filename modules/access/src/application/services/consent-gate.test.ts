import { describe, expect, test } from "bun:test";
import { fakeAccessRules } from "../testing/fake-access-rules";
import { ConsentGate } from "./consent-gate";

const run = async (consentAt: number | undefined) => {
  const done: string[] = [];

  await new ConsentGate(fakeAccessRules({ consentAt }).rules).pass(
    () => done.push("translated"),
    () => done.push("settings opened"),
  );

  return done;
};

describe("ConsentGate", () => {
  test("dot_click_before_consent_opens_the_settings_instead_of_translating", async () => {
    expect(await run(undefined)).toEqual(["settings opened"]);
  });

  test("dot_click_after_consent_translates", async () => {
    expect(await run(1)).toEqual(["translated"]);
  });
});
