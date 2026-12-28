import { describe, expect, test } from "bun:test";
import { fakeAccessRules } from "../access/testing/fake-access-rules";
import { runWithConsent } from "./consent-gate";

const run = async (consentAt: number | undefined) => {
  const done: string[] = [];

  await runWithConsent(
    fakeAccessRules({ consentAt }).rules,
    () => done.push("translated"),
    () => done.push("settings opened"),
  );

  return done;
};

describe("runWithConsent", () => {
  test("dot_click_before_consent_opens_the_settings_instead_of_translating", async () => {
    expect(await run(undefined)).toEqual(["settings opened"]);
  });

  test("dot_click_after_consent_translates", async () => {
    expect(await run(1)).toEqual(["translated"]);
  });
});
