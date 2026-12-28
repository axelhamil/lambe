import { describe, expect, mock, test } from "bun:test";
import { Result } from "@lambe/kernel/result";
import {
  type ProviderError,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import type { ServerDraft } from "../../domain/server";
import { ConnectionCheck } from "./connection-check";

const checkOf = (answer: Result<string[], ProviderError>): ConnectionCheck =>
  new ConnectionCheck({
    connect: () => ({
      id: "ollama",
      model: "translategemma:12b",
      chat: mock(),
      listModels: async () => answer,
    }),
  });

const DRAFT: ServerDraft = {
  kind: "ollama",
  baseUrl: "http://localhost:11434",
  model: "translategemma:12b",
  apiKey: "",
};

describe("ConnectionCheck", () => {
  test("reports_installed_model", async () => {
    const service = checkOf(Result.ok(["gemma3:4b", "translategemma:12b"]));

    const report = await service.check(DRAFT);

    expect(report.getValue()).toEqual({
      models: ["gemma3:4b", "translategemma:12b"],
      modelInstalled: true,
    });
  });

  test("reports_missing_model_with_the_installed_list", async () => {
    const service = checkOf(Result.ok(["gemma3:4b"]));

    const report = await service.check(DRAFT);

    expect(report.getValue()).toEqual({ models: ["gemma3:4b"], modelInstalled: false });
  });

  test("passes_the_provider_failure_through", async () => {
    const failure = providerError("PROVIDER_UNREACHABLE", "Ollama is not reachable.", {
      baseUrl: "http://localhost:11434",
    });
    const service = checkOf(Result.fail(failure));

    const report = await service.check(DRAFT);

    expect(report.getError()).toEqual(failure);
  });
});
